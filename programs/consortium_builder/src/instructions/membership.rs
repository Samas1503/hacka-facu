use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::errors::ConsortiumError;
use crate::events::{ConsortiumRefunded, ConsortiumSealed, MemberFunded, MemberWithdrew};
use crate::instructions::common::{now, consortium_signer_seeds, transfer_checked_cpi, validate_attestation_info, validate_token_account};
use crate::state::{CompanyAttestation, Config, Consortium, ConsortiumStatus};

pub fn sign_and_fund_handler<'info>(ctx: Context<'info, SignAndFund<'info>>) -> Result<()> {
    require!(ctx.accounts.consortium.status == ConsortiumStatus::Open, ConsortiumError::InvalidStatus);
    require!(now()? <= ctx.accounts.consortium.deadline_ts, ConsortiumError::DeadlinePassed);
    validate_attestation_info(
        &ctx.accounts.attestation.to_account_info(),
        &ctx.accounts.member.key(),
        &ctx.accounts.config.attester,
        ctx.accounts.consortium.deadline_ts,
    )?;

    let member_key = ctx.accounts.member.key();
    let index = ctx.accounts.consortium.members.iter().position(|m| m.authority == member_key).ok_or(error!(ConsortiumError::NotMember))?;
    require!(!ctx.accounts.consortium.members[index].signed, ConsortiumError::AlreadySigned);
    let amount = ctx.accounts.consortium.members[index].fund_amount;

    transfer_checked_cpi(
        ctx.accounts.token_program.to_account_info(),
        ctx.accounts.usdc_mint.to_account_info(),
        ctx.accounts.member_ata.to_account_info(),
        ctx.accounts.fund_vault.to_account_info(),
        ctx.accounts.member.to_account_info(),
        amount,
        ctx.accounts.usdc_mint.decimals,
        &[],
    )?;

    let consortium = &mut ctx.accounts.consortium;
    consortium.members[index].signed = true;
    consortium.members[index].deposited = amount;
    let sealed = consortium.members.iter().all(|m| m.signed);
    if sealed {
        consortium.status = ConsortiumStatus::Sealed;
    }

    emit_cpi!(MemberFunded { consortium: consortium.key(), member: member_key, amount, timestamp: now()? });
    if sealed {
        emit_cpi!(ConsortiumSealed { consortium: consortium.key(), timestamp: now()? });
    }
    Ok(())
}

pub fn withdraw_before_seal_handler<'info>(ctx: Context<'info, WithdrawBeforeSeal<'info>>) -> Result<()> {
    require!(ctx.accounts.consortium.status == ConsortiumStatus::Open, ConsortiumError::InvalidStatus);
    let member_key = ctx.accounts.member.key();
    let index = ctx.accounts.consortium.members.iter().position(|m| m.authority == member_key).ok_or(error!(ConsortiumError::NotMember))?;
    require!(ctx.accounts.consortium.members[index].signed, ConsortiumError::NotSigned);
    let amount = ctx.accounts.consortium.members[index].deposited;

    let id_bytes = ctx.accounts.consortium.id.to_le_bytes();
    let bump = [ctx.accounts.consortium.bump];
    let seeds = consortium_signer_seeds(&ctx.accounts.consortium.creator, &id_bytes, &bump);
    transfer_checked_cpi(
        ctx.accounts.token_program.to_account_info(),
        ctx.accounts.usdc_mint.to_account_info(),
        ctx.accounts.fund_vault.to_account_info(),
        ctx.accounts.member_ata.to_account_info(),
        ctx.accounts.consortium.to_account_info(),
        amount,
        ctx.accounts.usdc_mint.decimals,
        &[&seeds],
    )?;

    let consortium = &mut ctx.accounts.consortium;
    consortium.members[index].signed = false;
    consortium.members[index].deposited = 0;
    emit_cpi!(MemberWithdrew { consortium: consortium.key(), member: member_key, amount, timestamp: now()? });
    Ok(())
}

pub fn refund_if_expired_handler<'info>(ctx: Context<'info, RefundIfExpired<'info>>) -> Result<()> {
    require!(ctx.accounts.consortium.status == ConsortiumStatus::Open, ConsortiumError::InvalidStatus);
    require!(now()? > ctx.accounts.consortium.deadline_ts, ConsortiumError::DeadlineNotReached);
    require!(ctx.remaining_accounts.len() == ctx.accounts.consortium.members.len(), ConsortiumError::InvalidTokenAccount);

    let id_bytes = ctx.accounts.consortium.id.to_le_bytes();
    let bump = [ctx.accounts.consortium.bump];
    let seeds = consortium_signer_seeds(&ctx.accounts.consortium.creator, &id_bytes, &bump);
    let mut total = 0u64;

    for index in 0..ctx.accounts.consortium.members.len() {
        let member = ctx.accounts.consortium.members[index];
        let ata_info = ctx.remaining_accounts[index].clone();
        validate_token_account(&ata_info, &ctx.accounts.consortium.mint, &member.authority, &ctx.accounts.token_program)?;
        if member.deposited > 0 {
            transfer_checked_cpi(
                ctx.accounts.token_program.to_account_info(),
                ctx.accounts.usdc_mint.to_account_info(),
                ctx.accounts.fund_vault.to_account_info(),
                ata_info,
                ctx.accounts.consortium.to_account_info(),
                member.deposited,
                ctx.accounts.usdc_mint.decimals,
                &[&seeds],
            )?;
            total = total.checked_add(member.deposited).ok_or(error!(ConsortiumError::MathOverflow))?;
        }
    }

    let consortium = &mut ctx.accounts.consortium;
    for member in &mut consortium.members {
        member.deposited = 0;
        member.signed = false;
    }
    consortium.status = ConsortiumStatus::Refunded;
    emit_cpi!(ConsortiumRefunded { consortium: consortium.key(), total_refunded: total, timestamp: now()? });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct SignAndFund<'info> {
    #[account(mut)]
    pub member: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"consortium", consortium.creator.as_ref(), consortium.id.to_le_bytes().as_ref()], bump = consortium.bump)]
    pub consortium: Account<'info, Consortium>,
    #[account(seeds = [b"attestation", member.key().as_ref()], bump = attestation.bump)]
    pub attestation: Account<'info, CompanyAttestation>,
    #[account(address = consortium.mint, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = usdc_mint, token::authority = member, token::token_program = token_program)]
    pub member_ata: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, seeds = [b"fund_vault", consortium.key().as_ref()], bump = consortium.vault_bump, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program)]
    pub fund_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[event_cpi]
#[derive(Accounts)]
pub struct WithdrawBeforeSeal<'info> {
    #[account(mut)]
    pub member: Signer<'info>,
    #[account(mut, seeds = [b"consortium", consortium.creator.as_ref(), consortium.id.to_le_bytes().as_ref()], bump = consortium.bump)]
    pub consortium: Account<'info, Consortium>,
    #[account(address = consortium.mint, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = usdc_mint, token::authority = member, token::token_program = token_program)]
    pub member_ata: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, seeds = [b"fund_vault", consortium.key().as_ref()], bump = consortium.vault_bump, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program)]
    pub fund_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[event_cpi]
#[derive(Accounts)]
pub struct RefundIfExpired<'info> {
    pub executor: Signer<'info>,
    #[account(mut, seeds = [b"consortium", consortium.creator.as_ref(), consortium.id.to_le_bytes().as_ref()], bump = consortium.bump)]
    pub consortium: Account<'info, Consortium>,
    #[account(address = consortium.mint, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(mut, seeds = [b"fund_vault", consortium.key().as_ref()], bump = consortium.vault_bump, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program)]
    pub fund_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}
