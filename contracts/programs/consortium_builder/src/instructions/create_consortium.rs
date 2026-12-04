use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::errors::ConsortiumError;
use crate::events::ConsortiumCreated;
use crate::instructions::common::{now, validate_attestation_info};
use crate::state::{Config, Consortium, ConsortiumStatus, CreateConsortiumArgs, Member, MAX_DEADLINE_SECONDS, MAX_EXPENSE_PAYEES, MAX_MEMBERS, MAX_RESERVE_BPS, MIN_LOCAL_SHARE_BPS};

pub fn create_consortium_handler(ctx: Context<CreateConsortium>, args: CreateConsortiumArgs) -> Result<()> {
    require!(args.members.len() >= 2, ConsortiumError::TooFewMembers);
    require!(args.members.len() <= MAX_MEMBERS, ConsortiumError::TooManyMembers);
    require!(args.contract_hash != [0; 32], ConsortiumError::InvalidHash);
    require!(args.reserve_bps <= MAX_RESERVE_BPS, ConsortiumError::ReserveTooHigh);
    require!(args.expense_payees.len() <= MAX_EXPENSE_PAYEES, ConsortiumError::TooManyPayees);
    require!(args.reserve_bps == 0 || !args.expense_payees.is_empty(), ConsortiumError::MissingPayees);

    for i in 0..args.members.len() {
        require!(args.members[i].share_bps > 0 && args.members[i].fund_amount > 0, ConsortiumError::InvalidShares);
        for j in (i + 1)..args.members.len() {
            require_keys_neq!(args.members[i].authority, args.members[j].authority, ConsortiumError::DuplicateMember);
        }
    }
    for i in 0..args.expense_payees.len() {
        for j in (i + 1)..args.expense_payees.len() {
            require_keys_neq!(args.expense_payees[i], args.expense_payees[j], ConsortiumError::DuplicatePayee);
        }
    }

    let share_sum: u32 = args.members.iter().map(|m| m.share_bps as u32).sum();
    require!(share_sum == 10_000, ConsortiumError::InvalidShares);
    require!(args.members.iter().any(|m| m.authority == ctx.accounts.creator.key()), ConsortiumError::CreatorNotMember);
    require!((args.representative_index as usize) < args.members.len(), ConsortiumError::InvalidShares);

    let timestamp = now()?;
    require!(args.deadline_ts > timestamp && args.deadline_ts <= timestamp + MAX_DEADLINE_SECONDS, ConsortiumError::InvalidDeadline);
    require!(ctx.remaining_accounts.len() == args.members.len(), ConsortiumError::AttestationMismatch);

    let mut local_share_bps: u32 = 0;
    for (index, member) in args.members.iter().enumerate() {
        let attestation = validate_attestation_info(
            &ctx.remaining_accounts[index],
            &member.authority,
            &ctx.accounts.config.attester,
            args.deadline_ts,
        )?;
        if attestation.is_local {
            local_share_bps = local_share_bps.checked_add(member.share_bps as u32).ok_or(error!(ConsortiumError::MathOverflow))?;
        }
    }
    require!(local_share_bps >= MIN_LOCAL_SHARE_BPS as u32, ConsortiumError::InsufficientLocalShare);

    let fund_total = args.members.iter().try_fold(0u64, |acc, member| {
        acc.checked_add(member.fund_amount).ok_or(error!(ConsortiumError::MathOverflow))
    })?;
    let representative = args.members[args.representative_index as usize].authority;
    let consortium = &mut ctx.accounts.consortium;
    consortium.creator = ctx.accounts.creator.key();
    consortium.id = args.id;
    consortium.representative = representative;
    consortium.status = ConsortiumStatus::Open;
    consortium.mint = ctx.accounts.config.usdc_mint;
    consortium.contract_hash = args.contract_hash;
    consortium.tender_ref_hash = args.tender_ref_hash;
    consortium.deadline_ts = args.deadline_ts;
    consortium.fund_total = fund_total;
    consortium.local_share_bps = local_share_bps as u16;
    consortium.total_distributed = 0;
    consortium.payments_count = 0;
    consortium.created_at = timestamp;
    consortium.reserve_bps = args.reserve_bps;
    consortium.expense_payees = args.expense_payees;
    consortium.members = args.members.iter().map(|member| Member {
        authority: member.authority,
        share_bps: member.share_bps,
        fund_amount: member.fund_amount,
        deposited: 0,
        signed: false,
    }).collect();
    consortium.bump = ctx.bumps.consortium;
    consortium.vault_bump = ctx.bumps.fund_vault;
    consortium.reserve_bump = ctx.bumps.reserve_vault;

    emit_cpi!(ConsortiumCreated {
        consortium: consortium.key(),
        creator: consortium.creator,
        id: consortium.id,
        representative,
        contract_hash: consortium.contract_hash,
        tender_ref_hash: consortium.tender_ref_hash,
        deadline_ts: consortium.deadline_ts,
        fund_total,
        local_share_bps: consortium.local_share_bps,
        reserve_bps: consortium.reserve_bps,
        timestamp,
    });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
#[instruction(args: CreateConsortiumArgs)]
pub struct CreateConsortium<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(init, payer = creator, space = 8 + Consortium::INIT_SPACE, seeds = [b"consortium", creator.key().as_ref(), args.id.to_le_bytes().as_ref()], bump)]
    pub consortium: Account<'info, Consortium>,
    #[account(address = config.usdc_mint, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(init, payer = creator, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program, seeds = [b"fund_vault", consortium.key().as_ref()], bump)]
    pub fund_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(init, payer = creator, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program, seeds = [b"reserve_vault", consortium.key().as_ref()], bump)]
    pub reserve_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
