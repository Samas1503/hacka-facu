use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::errors::ConsortiumError;
use crate::events::{FundReleased, OutcomeSet};
use crate::instructions::common::{consortium_signer_seeds, now, split_by_bps, transfer_checked_cpi, validate_token_account};
use crate::state::{Consortium, ConsortiumStatus};

pub fn set_outcome_handler(ctx: Context<SetOutcome>, awarded: bool) -> Result<()> {
    require!(ctx.accounts.consortium.status == ConsortiumStatus::Sealed, ConsortiumError::InvalidStatus);
    require_keys_eq!(ctx.accounts.consortium.representative, ctx.accounts.representative.key(), ConsortiumError::Unauthorized);
    ctx.accounts.consortium.status = if awarded { ConsortiumStatus::Awarded } else { ConsortiumStatus::Lost };
    emit_cpi!(OutcomeSet { consortium: ctx.accounts.consortium.key(), awarded, timestamp: now()? });
    Ok(())
}

pub fn release_fund_handler<'info>(ctx: Context<'info, ReleaseFund<'info>>) -> Result<()> {
    let status = ctx.accounts.consortium.status;
    require!(status == ConsortiumStatus::Awarded || status == ConsortiumStatus::Lost, ConsortiumError::InvalidStatus);
    if status == ConsortiumStatus::Awarded {
        require_keys_eq!(ctx.accounts.consortium.representative, ctx.accounts.executor.key(), ConsortiumError::Unauthorized);
    }
    require!(ctx.remaining_accounts.len() == ctx.accounts.consortium.members.len(), ConsortiumError::InvalidTokenAccount);

    let id_bytes = ctx.accounts.consortium.id.to_le_bytes();
    let bump = [ctx.accounts.consortium.bump];
    let seeds = consortium_signer_seeds(&ctx.accounts.consortium.creator, &id_bytes, &bump);
    let reserve_total = ctx.accounts.reserve_vault.amount;
    let reserve_shares_bps: Vec<u16> = ctx.accounts.consortium.members.iter().map(|member| member.share_bps).collect();
    let reserve_shares = split_by_bps(reserve_total, &reserve_shares_bps)?;
    let reserve_released = reserve_total;
    let mut total_released = 0u64;

    for index in 0..ctx.accounts.consortium.members.len() {
        let member = ctx.accounts.consortium.members[index];
        let ata_info = ctx.remaining_accounts[index].clone();
        validate_token_account(&ata_info, &ctx.accounts.consortium.mint, &member.authority, &ctx.accounts.token_program)?;
        transfer_checked_cpi(
            ctx.accounts.token_program.to_account_info(),
            ctx.accounts.usdc_mint.to_account_info(),
            ctx.accounts.fund_vault.to_account_info(),
            ata_info.clone(),
            ctx.accounts.consortium.to_account_info(),
            member.deposited,
            ctx.accounts.usdc_mint.decimals,
            &[&seeds],
        )?;
        total_released = total_released.checked_add(member.deposited).ok_or(error!(ConsortiumError::MathOverflow))?;

        let reserve_share = reserve_shares[index];
        transfer_checked_cpi(
            ctx.accounts.token_program.to_account_info(),
            ctx.accounts.usdc_mint.to_account_info(),
            ctx.accounts.reserve_vault.to_account_info(),
            ata_info,
            ctx.accounts.consortium.to_account_info(),
            reserve_share,
            ctx.accounts.usdc_mint.decimals,
            &[&seeds],
        )?;
    }

    let consortium = &mut ctx.accounts.consortium;
    for member in &mut consortium.members {
        member.deposited = 0;
    }
    consortium.status = ConsortiumStatus::Closed;
    emit_cpi!(FundReleased { consortium: consortium.key(), total_released, reserve_released, timestamp: now()? });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct SetOutcome<'info> {
    pub representative: Signer<'info>,
    #[account(mut, seeds = [b"consortium", consortium.creator.as_ref(), consortium.id.to_le_bytes().as_ref()], bump = consortium.bump)]
    pub consortium: Account<'info, Consortium>,
}

#[event_cpi]
#[derive(Accounts)]
pub struct ReleaseFund<'info> {
    pub executor: Signer<'info>,
    #[account(mut, seeds = [b"consortium", consortium.creator.as_ref(), consortium.id.to_le_bytes().as_ref()], bump = consortium.bump)]
    pub consortium: Account<'info, Consortium>,
    #[account(address = consortium.mint, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(mut, seeds = [b"fund_vault", consortium.key().as_ref()], bump = consortium.vault_bump, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program)]
    pub fund_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, seeds = [b"reserve_vault", consortium.key().as_ref()], bump = consortium.reserve_bump, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program)]
    pub reserve_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}
