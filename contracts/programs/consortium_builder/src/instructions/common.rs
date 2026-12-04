use anchor_lang::prelude::*;
use anchor_spl::token_interface::{TokenAccount, TokenInterface, TransferChecked};
use anchor_spl::token_interface;

use crate::errors::ConsortiumError;
use crate::state::{CompanyAttestation, BPS_DENOMINATOR};

pub fn now() -> Result<i64> {
    Ok(Clock::get()?.unix_timestamp)
}

pub fn bps_amount(amount: u64, bps: u16) -> Result<u64> {
    let value = (amount as u128)
        .checked_mul(bps as u128)
        .ok_or(error!(ConsortiumError::MathOverflow))?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(error!(ConsortiumError::MathOverflow))?;
    u64::try_from(value).map_err(|_| error!(ConsortiumError::MathOverflow))
}


pub fn consortium_signer_seeds<'a>(creator: &'a Pubkey, id_bytes: &'a [u8; 8], bump: &'a [u8; 1]) -> [&'a [u8]; 4] {
    [b"consortium", creator.as_ref(), id_bytes, bump]
}

pub fn member_index(consortium: &crate::state::Consortium, authority: &Pubkey) -> Result<usize> {
    consortium
        .members
        .iter()
        .position(|member| member.authority == *authority)
        .ok_or(error!(ConsortiumError::NotMember))
}

pub fn split_by_bps(total: u64, shares_bps: &[u16]) -> Result<Vec<u64>> {
    let mut shares = Vec::with_capacity(shares_bps.len());
    let mut distributed = 0u64;
    for (index, share_bps) in shares_bps.iter().enumerate() {
        let share = if index + 1 == shares_bps.len() {
            total.checked_sub(distributed).ok_or(error!(ConsortiumError::MathOverflow))?
        } else {
            let share = bps_amount(total, *share_bps)?;
            distributed = distributed.checked_add(share).ok_or(error!(ConsortiumError::MathOverflow))?;
            share
        };
        shares.push(share);
    }
    Ok(shares)
}

pub fn validate_attestation_info(
    account: &AccountInfo,
    authority: &Pubkey,
    config_attester: &Pubkey,
    expires_after: i64,
) -> Result<CompanyAttestation> {
    let (expected, _) = Pubkey::find_program_address(
        &[b"attestation", authority.as_ref()],
        &crate::ID,
    );
    require_keys_eq!(account.key(), expected, ConsortiumError::AttestationMismatch);
    require_keys_eq!(*account.owner, crate::ID, ConsortiumError::AttestationMismatch);

    let data = account
        .try_borrow_data()
        .map_err(|_| error!(ConsortiumError::AttestationMismatch))?;
    let mut slice: &[u8] = &data;
    let attestation = CompanyAttestation::try_deserialize(&mut slice)
        .map_err(|_| error!(ConsortiumError::AttestationMismatch))?;

    require_keys_eq!(attestation.authority, *authority, ConsortiumError::AttestationMismatch);
    require_keys_eq!(attestation.issuer, *config_attester, ConsortiumError::InvalidAttester);
    require!(!attestation.revoked, ConsortiumError::AttestationRevoked);
    require!(attestation.expires_at > expires_after, ConsortiumError::AttestationExpired);
    Ok(attestation)
}

pub fn deserialize_token_account(account: &AccountInfo) -> Result<TokenAccount> {
    let data = account
        .try_borrow_data()
        .map_err(|_| error!(ConsortiumError::InvalidTokenAccount))?;
    let mut slice: &[u8] = &data;
    TokenAccount::try_deserialize_unchecked(&mut slice)
        .map_err(|_| error!(ConsortiumError::InvalidTokenAccount))
}

pub fn validate_token_account(
    account: &AccountInfo,
    mint: &Pubkey,
    owner: &Pubkey,
    token_program: &Interface<TokenInterface>,
) -> Result<TokenAccount> {
    require_keys_eq!(*account.owner, token_program.key(), ConsortiumError::InvalidTokenAccount);
    let token_account = deserialize_token_account(account)?;
    require_keys_eq!(token_account.mint, *mint, ConsortiumError::InvalidTokenAccount);
    require_keys_eq!(token_account.owner, *owner, ConsortiumError::InvalidTokenAccount);
    Ok(token_account)
}

pub fn transfer_checked_cpi<'info>(
    token_program: AccountInfo<'info>,
    mint: AccountInfo<'info>,
    from: AccountInfo<'info>,
    to: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    amount: u64,
    decimals: u8,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    let accounts = TransferChecked {
        mint: mint.to_account_info(),
        from,
        to,
        authority,
    };
    let ctx = if signer_seeds.is_empty() {
        CpiContext::new(token_program.key(), accounts)
    } else {
        CpiContext::new_with_signer(token_program.key(), accounts, signer_seeds)
    };
    token_interface::transfer_checked(ctx, amount, decimals)
}
