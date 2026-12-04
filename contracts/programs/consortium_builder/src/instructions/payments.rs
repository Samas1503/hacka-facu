use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::errors::ConsortiumError;
use crate::events::{ExpensePaid, PaymentDistributed};
use crate::instructions::common::{bps_amount, consortium_signer_seeds, now, split_by_bps, transfer_checked_cpi, validate_token_account};
use crate::state::{Config, Consortium, ConsortiumStatus, PaymentReceipt};

pub fn distribute_payment_handler<'info>(ctx: Context<'info, DistributePayment<'info>>, amount: u64, reference_hash: [u8; 32]) -> Result<()> {
    require!(ctx.accounts.consortium.status == ConsortiumStatus::Awarded, ConsortiumError::InvalidStatus);
    require!(amount > 0, ConsortiumError::InvalidAmount);
    require!(reference_hash != [0; 32], ConsortiumError::InvalidHash);
    require!(ctx.remaining_accounts.len() == ctx.accounts.consortium.members.len(), ConsortiumError::InvalidTokenAccount);

    let fee = bps_amount(amount, ctx.accounts.config.fee_bps)?;
    let net = amount.checked_sub(fee).ok_or(error!(ConsortiumError::MathOverflow))?;
    let reserve = bps_amount(net, ctx.accounts.consortium.reserve_bps)?;
    let distributable = net.checked_sub(reserve).ok_or(error!(ConsortiumError::MathOverflow))?;

    let shares_bps: Vec<u16> = ctx.accounts.consortium.members.iter().map(|member| member.share_bps).collect();
    let shares = split_by_bps(distributable, &shares_bps)?;

    transfer_checked_cpi(
        ctx.accounts.token_program.to_account_info(),
        ctx.accounts.usdc_mint.to_account_info(),
        ctx.accounts.payer_ata.to_account_info(),
        ctx.accounts.treasury.to_account_info(),
        ctx.accounts.payer.to_account_info(),
        fee,
        ctx.accounts.usdc_mint.decimals,
        &[],
    )?;
    transfer_checked_cpi(
        ctx.accounts.token_program.to_account_info(),
        ctx.accounts.usdc_mint.to_account_info(),
        ctx.accounts.payer_ata.to_account_info(),
        ctx.accounts.reserve_vault.to_account_info(),
        ctx.accounts.payer.to_account_info(),
        reserve,
        ctx.accounts.usdc_mint.decimals,
        &[],
    )?;
    for (index, member) in ctx.accounts.consortium.members.iter().enumerate() {
        let ata_info = ctx.remaining_accounts[index].clone();
        validate_token_account(&ata_info, &ctx.accounts.consortium.mint, &member.authority, &ctx.accounts.token_program)?;
        transfer_checked_cpi(
            ctx.accounts.token_program.to_account_info(),
            ctx.accounts.usdc_mint.to_account_info(),
            ctx.accounts.payer_ata.to_account_info(),
            ata_info,
            ctx.accounts.payer.to_account_info(),
            shares[index],
            ctx.accounts.usdc_mint.decimals,
            &[],
        )?;
    }

    let receipt = &mut ctx.accounts.payment_receipt;
    receipt.consortium = ctx.accounts.consortium.key();
    receipt.reference_hash = reference_hash;
    receipt.payer = ctx.accounts.payer.key();
    receipt.amount = amount;
    receipt.fee = fee;
    receipt.reserve = reserve;
    receipt.paid_at = now()?;
    receipt.bump = ctx.bumps.payment_receipt;

    let consortium = &mut ctx.accounts.consortium;
    consortium.total_distributed = consortium.total_distributed.checked_add(distributable).ok_or(error!(ConsortiumError::MathOverflow))?;
    consortium.payments_count = consortium.payments_count.checked_add(1).ok_or(error!(ConsortiumError::MathOverflow))?;

    emit_cpi!(PaymentDistributed { consortium: consortium.key(), reference_hash, amount, fee, reserve, shares, timestamp: now()? });
    Ok(())
}

pub fn pay_expense_handler<'info>(ctx: Context<'info, PayExpense<'info>>, amount: u64, expense_ref_hash: [u8; 32]) -> Result<()> {
    require!(ctx.accounts.consortium.status == ConsortiumStatus::Awarded, ConsortiumError::InvalidStatus);
    require_keys_eq!(ctx.accounts.consortium.representative, ctx.accounts.representative.key(), ConsortiumError::Unauthorized);
    require!(amount > 0, ConsortiumError::InvalidAmount);
    require!(expense_ref_hash != [0; 32], ConsortiumError::InvalidHash);
    require!(ctx.accounts.consortium.expense_payees.contains(&ctx.accounts.payee.key()), ConsortiumError::PayeeNotAllowed);
    require!(amount <= ctx.accounts.reserve_vault.amount, ConsortiumError::InsufficientReserve);

    let id_bytes = ctx.accounts.consortium.id.to_le_bytes();
    let bump = [ctx.accounts.consortium.bump];
    let seeds = consortium_signer_seeds(&ctx.accounts.consortium.creator, &id_bytes, &bump);
    transfer_checked_cpi(
        ctx.accounts.token_program.to_account_info(),
        ctx.accounts.usdc_mint.to_account_info(),
        ctx.accounts.reserve_vault.to_account_info(),
        ctx.accounts.payee_ata.to_account_info(),
        ctx.accounts.consortium.to_account_info(),
        amount,
        ctx.accounts.usdc_mint.decimals,
        &[&seeds],
    )?;

    emit_cpi!(ExpensePaid { consortium: ctx.accounts.consortium.key(), payee: ctx.accounts.payee.key(), amount, expense_ref_hash, timestamp: now()? });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
#[instruction(amount: u64, reference_hash: [u8; 32])]
pub struct DistributePayment<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"consortium", consortium.creator.as_ref(), consortium.id.to_le_bytes().as_ref()], bump = consortium.bump)]
    pub consortium: Account<'info, Consortium>,
    #[account(init, payer = payer, space = 8 + PaymentReceipt::INIT_SPACE, seeds = [b"payment", consortium.key().as_ref(), reference_hash.as_ref()], bump)]
    pub payment_receipt: Account<'info, PaymentReceipt>,
    #[account(address = consortium.mint, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = usdc_mint, token::authority = payer, token::token_program = token_program)]
    pub payer_ata: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, address = config.treasury, token::mint = usdc_mint, token::token_program = token_program)]
    pub treasury: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, seeds = [b"reserve_vault", consortium.key().as_ref()], bump = consortium.reserve_bump, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program)]
    pub reserve_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

#[event_cpi]
#[derive(Accounts)]
pub struct PayExpense<'info> {
    pub representative: Signer<'info>,
    #[account(mut, seeds = [b"consortium", consortium.creator.as_ref(), consortium.id.to_le_bytes().as_ref()], bump = consortium.bump)]
    pub consortium: Account<'info, Consortium>,
    /// CHECK: solo se valida que esté en expense_payees y que payee_ata le pertenezca.
    pub payee: UncheckedAccount<'info>,
    #[account(address = consortium.mint, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = usdc_mint, token::authority = payee, token::token_program = token_program)]
    pub payee_ata: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, seeds = [b"reserve_vault", consortium.key().as_ref()], bump = consortium.reserve_bump, token::mint = usdc_mint, token::authority = consortium, token::token_program = token_program)]
    pub reserve_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}
