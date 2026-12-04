use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::errors::ConsortiumError;
use crate::state::{Config, MAX_FEE_BPS};

fn validate_and_apply_config(
    config: &mut Config,
    attester: Pubkey,
    usdc_mint: Pubkey,
    treasury: Pubkey,
    fee_bps: u16,
) -> Result<()> {
    require!(fee_bps <= MAX_FEE_BPS, ConsortiumError::FeeTooHigh);
    config.attester = attester;
    config.usdc_mint = usdc_mint;
    config.treasury = treasury;
    config.fee_bps = fee_bps;
    Ok(())
}

pub fn initialize_config_handler(
    ctx: Context<InitializeConfig>,
    attester: Pubkey,
    usdc_mint: Pubkey,
    treasury: Pubkey,
    fee_bps: u16,
) -> Result<()> {
    let config = &mut ctx.accounts.config;
    validate_and_apply_config(config, attester, usdc_mint, treasury, fee_bps)?;
    config.admin = ctx.accounts.admin.key();
    config.bump = ctx.bumps.config;
    Ok(())
}

pub fn update_config_handler(
    ctx: Context<UpdateConfig>,
    attester: Pubkey,
    usdc_mint: Pubkey,
    treasury: Pubkey,
    fee_bps: u16,
) -> Result<()> {
    require_keys_eq!(ctx.accounts.config.admin, ctx.accounts.admin.key(), ConsortiumError::Unauthorized);
    validate_and_apply_config(&mut ctx.accounts.config, attester, usdc_mint, treasury, fee_bps)
}

#[derive(Accounts)]
#[instruction(attester: Pubkey, usdc_mint_key: Pubkey, treasury_key: Pubkey, fee_bps: u16)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(address = usdc_mint_key, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(address = treasury_key, token::mint = usdc_mint, token::token_program = token_program)]
    pub treasury: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(attester: Pubkey, usdc_mint_key: Pubkey, treasury_key: Pubkey, fee_bps: u16)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(address = usdc_mint_key, mint::token_program = token_program)]
    pub usdc_mint: InterfaceAccount<'info, Mint>,
    #[account(address = treasury_key, token::mint = usdc_mint, token::token_program = token_program)]
    pub treasury: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}
