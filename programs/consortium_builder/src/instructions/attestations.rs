use anchor_lang::prelude::*;

use crate::errors::ConsortiumError;
use crate::events::{AttestationRefreshed, AttestationRevoked, CompanyAttested};
use crate::instructions::common::now;
use crate::state::{CompanyAttestation, Config};

pub fn attest_company_handler(
    ctx: Context<AttestCompany>,
    root_hash: [u8; 32],
    cuit_commitment: [u8; 32],
    is_local: bool,
    expires_at: i64,
) -> Result<()> {
    require_keys_eq!(ctx.accounts.config.attester, ctx.accounts.attester.key(), ConsortiumError::InvalidAttester);
    require!(expires_at > now()?, ConsortiumError::AttestationExpired);

    let attestation = &mut ctx.accounts.attestation;
    attestation.authority = ctx.accounts.authority.key();
    attestation.issuer = ctx.accounts.attester.key();
    attestation.root_hash = root_hash;
    attestation.cuit_commitment = cuit_commitment;
    attestation.is_local = is_local;
    attestation.issued_at = now()?;
    attestation.expires_at = expires_at;
    attestation.revoked = false;
    attestation.bump = ctx.bumps.attestation;

    emit_cpi!(CompanyAttested {
        attestation: attestation.key(),
        authority: attestation.authority,
        issuer: attestation.issuer,
        root_hash,
        is_local,
        expires_at,
        timestamp: now()?,
    });
    Ok(())
}

pub fn refresh_attestation_handler(
    ctx: Context<RefreshAttestation>,
    root_hash: [u8; 32],
    is_local: bool,
    expires_at: i64,
) -> Result<()> {
    require_keys_eq!(ctx.accounts.config.attester, ctx.accounts.attester.key(), ConsortiumError::InvalidAttester);
    require!(expires_at > now()?, ConsortiumError::AttestationExpired);

    let attestation = &mut ctx.accounts.attestation;
    attestation.issuer = ctx.accounts.attester.key();
    attestation.root_hash = root_hash;
    attestation.is_local = is_local;
    attestation.issued_at = now()?;
    attestation.expires_at = expires_at;
    emit_cpi!(AttestationRefreshed {
        attestation: attestation.key(),
        authority: attestation.authority,
        root_hash,
        is_local,
        expires_at,
        timestamp: now()?,
    });
    Ok(())
}

pub fn revoke_attestation_handler(ctx: Context<RevokeAttestation>) -> Result<()> {
    require_keys_eq!(ctx.accounts.config.attester, ctx.accounts.attester.key(), ConsortiumError::InvalidAttester);
    ctx.accounts.attestation.revoked = true;
    emit_cpi!(AttestationRevoked {
        attestation: ctx.accounts.attestation.key(),
        authority: ctx.accounts.attestation.authority,
        timestamp: now()?,
    });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct AttestCompany<'info> {
    #[account(mut)]
    pub attester: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    /// CHECK: solo se usa como seed pública de la attestation; no necesita firmar.
    pub authority: UncheckedAccount<'info>,
    #[account(init, payer = attester, space = 8 + CompanyAttestation::INIT_SPACE, seeds = [b"attestation", authority.key().as_ref()], bump)]
    pub attestation: Account<'info, CompanyAttestation>,
    pub system_program: Program<'info, System>,
}

#[event_cpi]
#[derive(Accounts)]
pub struct RefreshAttestation<'info> {
    pub attester: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    /// CHECK: seed pública de la attestation.
    pub authority: UncheckedAccount<'info>,
    #[account(mut, seeds = [b"attestation", authority.key().as_ref()], bump = attestation.bump)]
    pub attestation: Account<'info, CompanyAttestation>,
}

#[event_cpi]
#[derive(Accounts)]
pub struct RevokeAttestation<'info> {
    pub attester: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    /// CHECK: seed pública de la attestation.
    pub authority: UncheckedAccount<'info>,
    #[account(mut, seeds = [b"attestation", authority.key().as_ref()], bump = attestation.bump)]
    pub attestation: Account<'info, CompanyAttestation>,
}
