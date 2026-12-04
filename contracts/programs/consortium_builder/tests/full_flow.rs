mod common;

use anchor_lang::prelude::Pubkey;
use anchor_lang::{AnchorDeserialize, Discriminator};
use anchor_lang::solana_program::system_program;
use anchor_litesvm::{AssertionHelpers, Signer, TestHelpers};
use common::*;
use consortium_builder::events::PaymentDistributed;
use consortium_builder::state::{Consortium, ConsortiumStatus, PaymentReceipt};

fn parse_cpi_event<T>(result: &anchor_litesvm::TransactionResult) -> T
where
    T: AnchorDeserialize + Discriminator,
{
    const EVENT_IX_TAG: &[u8; 8] = &[228, 69, 165, 46, 81, 203, 154, 29];
    for inner_instructions in &result.inner().inner_instructions {
        for inner in inner_instructions {
            let data = &inner.instruction.data;
            if data.len() >= 16 && data[..8] == EVENT_IX_TAG[..] && data[8..16] == T::DISCRIMINATOR[..] {
                let mut payload = &data[16..];
                return T::deserialize(&mut payload).expect("event payload should deserialize");
            }
        }
    }
    panic!("event not found in emit_cpi inner instructions");
}

#[test]
fn attestation_rejects_non_config_attester() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attestation_pda(&company.pubkey());
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::AttestCompany {
            attester: env.admin.pubkey(),
            config: env.config,
            authority: company.pubkey(),
            attestation,
            system_program: system_program::id(),
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::AttestCompany {
            root_hash: [1; 32], cuit_commitment: [2; 32], is_local: true, expires_at: 20_000,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_anchor_error("InvalidAttester");
}

#[test]
fn create_sign_and_seal_consortium() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let payee = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let fixture = create_standard_consortium(&mut ctx, &env, 1_000, vec![payee.pubkey()]);
    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Open);
    let consortium: Consortium = ctx.get_account(&fixture.consortium).unwrap();
    assert_eq!(consortium.fund_total, 250_000);
    assert_eq!(consortium.local_share_bps, 7_000);
    assert_eq!(consortium.reserve_bps, 1_000);
    assert_eq!(consortium.expense_payees, vec![payee.pubkey()]);

    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_success();
    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Open);
    sign_and_fund(&mut ctx, &env, &fixture, 1).assert_success();
    sign_and_fund(&mut ctx, &env, &fixture, 2).assert_success();
    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Sealed);
    ctx.svm.assert_token_balance(&fixture.fund_vault, 250_000);
}

#[test]
fn sign_and_fund_rejects_double_signature() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_success();
    ctx.svm.expire_blockhash();
    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_anchor_error("AlreadySigned");
}

#[test]
fn award_distribute_payment_and_pay_expense_exact_cascade() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let payee = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let payee_ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &payee).unwrap();
    let fixture = create_consortium_with_config(
        &mut ctx,
        &env,
        43,
        1_000,
        vec![payee.pubkey()],
        &[
            MemberSpec { share_bps: 4_500, fund_amount: 100_000, is_local: true },
            MemberSpec { share_bps: 3_500, fund_amount: 80_000, is_local: false },
            MemberSpec { share_bps: 2_000, fund_amount: 70_000, is_local: true },
        ],
    );
    for i in 0..3 { sign_and_fund(&mut ctx, &env, &fixture, i).assert_success(); }

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SetOutcome {
            representative: fixture.members[0].pubkey(),
            consortium: fixture.consortium,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SetOutcome { awarded: true })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();
    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Awarded);

    let payer = ctx.svm.create_funded_account(3_000_000_000).unwrap();
    let payer_ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &payer).unwrap();
    ctx.svm.mint_to(&env.usdc_mint.pubkey(), &payer_ata, &env.admin, 50_000).unwrap();
    let reference_hash = [9; 32];
    let receipt = Pubkey::find_program_address(&[b"payment", fixture.consortium.as_ref(), reference_hash.as_ref()], &consortium_builder::ID).0;
    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::DistributePayment {
            payer: payer.pubkey(),
            config: env.config,
            consortium: fixture.consortium,
            payment_receipt: receipt,
            usdc_mint: env.usdc_mint.pubkey(),
            payer_ata,
            treasury: env.treasury,
            reserve_vault: fixture.reserve_vault,
            token_program: TOKEN_PROGRAM,
            system_program: system_program::id(),
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::DistributePayment { amount: 50_000, reference_hash })
        .instruction().unwrap();
    ix.accounts.extend(fixture.member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    let payment_result = ctx.execute_instruction(ix, &[&payer]).unwrap();
    payment_result.assert_success();
    let payment_event: PaymentDistributed = parse_cpi_event(&payment_result);
    assert_eq!(payment_event.amount, 50_000);
    assert_eq!(payment_event.fee, 250);
    assert_eq!(payment_event.reserve, 4_975);
    assert_eq!(payment_event.shares, vec![20_148, 15_671, 8_956]);

    ctx.svm.assert_token_balance(&env.treasury, 250);
    ctx.svm.assert_token_balance(&fixture.reserve_vault, 4_975);
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 120_148);
    ctx.svm.assert_token_balance(&fixture.member_atas[1], 95_671);
    ctx.svm.assert_token_balance(&fixture.member_atas[2], 78_956);
    let receipt_account: PaymentReceipt = ctx.get_account(&receipt).unwrap();
    assert_eq!(receipt_account.amount, 50_000);
    assert_eq!(receipt_account.fee, 250);
    assert_eq!(receipt_account.reserve, 4_975);
    let consortium_account: Consortium = ctx.get_account(&fixture.consortium).unwrap();
    assert_eq!(consortium_account.total_distributed, 44_775);
    assert_eq!(consortium_account.payments_count, 1);

    let expense_ref = [4; 32];
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::PayExpense {
            representative: fixture.members[0].pubkey(),
            consortium: fixture.consortium,
            payee: payee.pubkey(),
            usdc_mint: env.usdc_mint.pubkey(),
            payee_ata,
            reserve_vault: fixture.reserve_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::PayExpense { amount: 1_200, expense_ref_hash: expense_ref })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();
    ctx.svm.assert_token_balance(&payee_ata, 1_200);
    ctx.svm.assert_token_balance(&fixture.reserve_vault, 3_775);

    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::ReleaseFund {
            executor: fixture.members[0].pubkey(),
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault,
            reserve_vault: fixture.reserve_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::ReleaseFund {})
        .instruction().unwrap();
    ix.accounts.extend(fixture.member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ctx.svm.expire_blockhash();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();
    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Closed);
    ctx.svm.assert_token_balance(&fixture.reserve_vault, 0);
    ctx.svm.assert_token_balance(&fixture.fund_vault, 0);
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 221_846);
    ctx.svm.assert_token_balance(&fixture.member_atas[1], 176_992);
    ctx.svm.assert_token_balance(&fixture.member_atas[2], 149_712);
}

#[test]
fn pay_expense_rejects_unwhitelisted_payee() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 1_000, vec![Pubkey::new_unique()]);
    for i in 0..3 { sign_and_fund(&mut ctx, &env, &fixture, i).assert_success(); }
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SetOutcome {
            representative: fixture.members[0].pubkey(), consortium: fixture.consortium,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SetOutcome { awarded: true }).instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();

    let outsider = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let outsider_ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &outsider).unwrap();
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::PayExpense {
            representative: fixture.members[0].pubkey(), consortium: fixture.consortium,
            payee: outsider.pubkey(), usdc_mint: env.usdc_mint.pubkey(), payee_ata: outsider_ata,
            reserve_vault: fixture.reserve_vault, token_program: TOKEN_PROGRAM,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::PayExpense { amount: 1, expense_ref_hash: [3; 32] }).instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_anchor_error("PayeeNotAllowed");
}

#[test]
fn withdraw_before_seal_returns_deposit_and_unsigns_member() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_success();
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 100_000);

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::WithdrawBeforeSeal {
            member: fixture.members[0].pubkey(),
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            member_ata: fixture.member_atas[0],
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::WithdrawBeforeSeal {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 200_000);
    ctx.svm.assert_token_balance(&fixture.fund_vault, 0);
    let consortium: consortium_builder::state::Consortium = ctx.get_account(&fixture.consortium).unwrap();
    assert!(!consortium.members[0].signed);
    assert_eq!(consortium.members[0].deposited, 0);
}

#[test]
fn refund_if_expired_returns_only_deposited_amounts() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_success();
    sign_and_fund(&mut ctx, &env, &fixture, 1).assert_success();

    let mut clock = ctx.svm.get_sysvar::<anchor_lang::solana_program::clock::Clock>();
    clock.unix_timestamp = fixture.deadline_ts + 1;
    ctx.svm.set_sysvar(&clock);
    ctx.svm.expire_blockhash();

    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::RefundIfExpired {
            executor: env.admin.pubkey(),
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefundIfExpired {})
        .instruction().unwrap();
    ix.accounts.extend(fixture.member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_success();
    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Refunded);
    ctx.svm.assert_token_balance(&fixture.fund_vault, 0);
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 200_000);
    ctx.svm.assert_token_balance(&fixture.member_atas[1], 160_000);
}

#[test]
fn lost_consortium_release_returns_funds_and_closes() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    for i in 0..3 { sign_and_fund(&mut ctx, &env, &fixture, i).assert_success(); }
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SetOutcome {
            representative: fixture.members[0].pubkey(), consortium: fixture.consortium,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SetOutcome { awarded: false }).instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();

    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::ReleaseFund {
            executor: env.admin.pubkey(),
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault,
            reserve_vault: fixture.reserve_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::ReleaseFund {})
        .instruction().unwrap();
    ix.accounts.extend(fixture.member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_success();
    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Closed);
    ctx.svm.assert_token_balance(&fixture.fund_vault, 0);
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 200_000);
    ctx.svm.assert_token_balance(&fixture.member_atas[1], 160_000);
    ctx.svm.assert_token_balance(&fixture.member_atas[2], 140_000);
}

#[test]
fn refresh_and_revoke_attestation_update_state() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attest_company(&mut ctx, &env, &company, true, 20_000);

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RefreshAttestation {
            attester: env.attester.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefreshAttestation { root_hash: [5; 32], is_local: false, expires_at: 30_000 })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_success();
    let account: consortium_builder::state::CompanyAttestation = ctx.get_account(&attestation).unwrap();
    assert_eq!(account.root_hash, [5; 32]);
    assert!(!account.is_local);
    assert_eq!(account.expires_at, 30_000);

    ctx.svm.expire_blockhash();
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RevokeAttestation {
            attester: env.attester.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RevokeAttestation {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_success();
    let account: consortium_builder::state::CompanyAttestation = ctx.get_account(&attestation).unwrap();
    assert!(account.revoked);
}

#[test]
fn sign_and_fund_rejects_revoked_attestation() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RevokeAttestation {
            attester: env.attester.pubkey(), config: env.config,
            authority: fixture.members[0].pubkey(), attestation: fixture.attestations[0],
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RevokeAttestation {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_success();
    ctx.svm.expire_blockhash();
    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_anchor_error("AttestationRevoked");
}

#[test]
fn awarded_release_requires_representative() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    for i in 0..3 { sign_and_fund(&mut ctx, &env, &fixture, i).assert_success(); }
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SetOutcome {
            representative: fixture.members[0].pubkey(), consortium: fixture.consortium,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SetOutcome { awarded: true }).instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();
    ctx.svm.expire_blockhash();

    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::ReleaseFund {
            executor: env.admin.pubkey(), consortium: fixture.consortium, usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault, reserve_vault: fixture.reserve_vault, token_program: TOKEN_PROGRAM,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::ReleaseFund {}).instruction().unwrap();
    ix.accounts.extend(fixture.member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_anchor_error("Unauthorized");
}

#[test]
fn sign_and_fund_rejects_after_deadline() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);

    let mut clock = ctx.svm.get_sysvar::<anchor_lang::solana_program::clock::Clock>();
    clock.unix_timestamp = fixture.deadline_ts + 1;
    ctx.svm.set_sysvar(&clock);
    ctx.svm.expire_blockhash();
    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_anchor_error("DeadlinePassed");
}

#[test]
fn sign_and_fund_rejects_attested_non_member() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    let outsider = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let outsider_ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &outsider).unwrap();
    let attestation = attest_company(&mut ctx, &env, &outsider, true, 20_000);
    ctx.svm.expire_blockhash();

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SignAndFund {
            member: outsider.pubkey(),
            config: env.config,
            consortium: fixture.consortium,
            attestation,
            usdc_mint: env.usdc_mint.pubkey(),
            member_ata: outsider_ata,
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SignAndFund {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&outsider]).unwrap().assert_anchor_error("NotMember");
}

#[test]
fn refund_if_expired_rejects_before_deadline() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);

    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::RefundIfExpired {
            executor: env.admin.pubkey(),
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefundIfExpired {})
        .instruction().unwrap();
    ix.accounts.extend(fixture.member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_anchor_error("DeadlineNotReached");
}

#[test]
fn refund_if_expired_rejects_wrong_member_ata() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_success();

    let mut clock = ctx.svm.get_sysvar::<anchor_lang::solana_program::clock::Clock>();
    clock.unix_timestamp = fixture.deadline_ts + 1;
    ctx.svm.set_sysvar(&clock);
    ctx.svm.expire_blockhash();

    let wrong_order = [fixture.member_atas[1], fixture.member_atas[0], fixture.member_atas[2]];
    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::RefundIfExpired {
            executor: env.admin.pubkey(),
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefundIfExpired {})
        .instruction().unwrap();
    ix.accounts.extend(wrong_order.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_anchor_error("InvalidTokenAccount");
}

#[test]
fn distribute_payment_rejects_zero_amount_and_zero_hash() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    award_consortium(&mut ctx, &env, &fixture);
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, 10_000);

    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 0, [8; 32])
        .assert_anchor_error("InvalidAmount");
    ctx.svm.expire_blockhash();
    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 1, [0; 32])
        .assert_anchor_error("InvalidHash");
}

#[test]
fn distribute_payment_rejects_duplicate_reference() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    award_consortium(&mut ctx, &env, &fixture);
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, 10_000);

    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 1_000, [8; 32]).assert_success();
    ctx.svm.expire_blockhash();
    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 1_000, [8; 32]).assert_failure();
}

#[test]
fn distribute_payment_rejects_invalid_payer_mint() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    award_consortium(&mut ctx, &env, &fixture);
    let wrong_mint = ctx.svm.create_token_mint(&env.admin, 6).unwrap();
    let payer = ctx.svm.create_funded_account(3_000_000_000).unwrap();
    let wrong_ata = ctx.svm.create_associated_token_account(&wrong_mint.pubkey(), &payer).unwrap();
    ctx.svm.mint_to(&wrong_mint.pubkey(), &wrong_ata, &env.admin, 10_000).unwrap();

    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, wrong_ata, 1_000, [8; 32]).assert_failure();
}

#[test]
fn distribute_payment_rejects_wrong_member_ata() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    award_consortium(&mut ctx, &env, &fixture);
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, 10_000);
    let wrong_order = [fixture.member_atas[1], fixture.member_atas[0], fixture.member_atas[2]];
    let ix = distribute_payment_ix(&ctx, &env, &fixture, &payer, payer_ata, 1_000, [8; 32], &wrong_order);
    ctx.execute_instruction(ix, &[&payer]).unwrap().assert_anchor_error("InvalidTokenAccount");
}

#[test]
fn distribute_payment_with_zero_reserve_matches_p0_split() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_consortium_with_config(
        &mut ctx,
        &env,
        44,
        0,
        vec![],
        &[
            MemberSpec { share_bps: 4_500, fund_amount: 100_000, is_local: true },
            MemberSpec { share_bps: 3_500, fund_amount: 80_000, is_local: false },
            MemberSpec { share_bps: 2_000, fund_amount: 70_000, is_local: true },
        ],
    );
    award_consortium(&mut ctx, &env, &fixture);
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, 50_101);

    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 50_000, [11; 32]).assert_success();
    ctx.svm.assert_token_balance(&env.treasury, 250);
    ctx.svm.assert_token_balance(&fixture.reserve_vault, 0);
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 122_387);
    ctx.svm.assert_token_balance(&fixture.member_atas[1], 97_412);
    ctx.svm.assert_token_balance(&fixture.member_atas[2], 79_951);
    let receipt: PaymentReceipt = ctx.get_account(&payment_receipt_pda(fixture.consortium, &[11; 32])).unwrap();
    assert_eq!(receipt.reserve, 0);
    let consortium: Consortium = ctx.get_account(&fixture.consortium).unwrap();
    assert_eq!(consortium.total_distributed, 49_750);
    assert_eq!(consortium.payments_count, 1);

    ctx.svm.expire_blockhash();
    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 101, [12; 32]).assert_success();
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 122_432);
    ctx.svm.assert_token_balance(&fixture.member_atas[1], 97_447);
    ctx.svm.assert_token_balance(&fixture.member_atas[2], 79_972);
    let consortium: Consortium = ctx.get_account(&fixture.consortium).unwrap();
    assert_eq!(consortium.total_distributed, 49_851);
    assert_eq!(consortium.payments_count, 2);
}

#[test]
fn pay_expense_rejects_invalid_amount_hash_and_insufficient_reserve() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let payee = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let payee_ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &payee).unwrap();
    let fixture = create_standard_consortium(&mut ctx, &env, 1_000, vec![payee.pubkey()]);
    award_consortium(&mut ctx, &env, &fixture);
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, 10_000);
    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 10_000, [12; 32]).assert_success();
    ctx.svm.assert_token_balance(&fixture.reserve_vault, 995);

    let ix = pay_expense_ix(&ctx, &env, &fixture, fixture.members[0].pubkey(), payee.pubkey(), payee_ata, 0, [1; 32]);
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_anchor_error("InvalidAmount");
    ctx.svm.expire_blockhash();
    let ix = pay_expense_ix(&ctx, &env, &fixture, fixture.members[0].pubkey(), payee.pubkey(), payee_ata, 1, [0; 32]);
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_anchor_error("InvalidHash");
    ctx.svm.expire_blockhash();
    let ix = pay_expense_ix(&ctx, &env, &fixture, fixture.members[0].pubkey(), payee.pubkey(), payee_ata, 996, [1; 32]);
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_anchor_error("InsufficientReserve");
}

#[test]
fn attest_company_rejects_expiry_in_the_past() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attestation_pda(&company.pubkey());
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::AttestCompany {
            attester: env.attester.pubkey(),
            config: env.config,
            authority: company.pubkey(),
            attestation,
            system_program: system_program::id(),
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::AttestCompany {
            root_hash: [1; 32],
            cuit_commitment: [2; 32],
            is_local: true,
            expires_at: -1,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_anchor_error("AttestationExpired");
}

#[test]
fn refresh_attestation_rejects_bad_attester_and_past_expiry() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attest_company(&mut ctx, &env, &company, true, 20_000);

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RefreshAttestation {
            attester: env.admin.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefreshAttestation { root_hash: [5; 32], is_local: true, expires_at: 30_000 })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_anchor_error("InvalidAttester");
    ctx.svm.expire_blockhash();

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RefreshAttestation {
            attester: env.attester.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefreshAttestation { root_hash: [5; 32], is_local: true, expires_at: -1 })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_anchor_error("AttestationExpired");
}

#[test]
fn refresh_attestation_does_not_unrevoke_a_revoked_attestation() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attest_company(&mut ctx, &env, &company, true, 20_000);
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RevokeAttestation {
            attester: env.attester.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RevokeAttestation {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_success();
    ctx.svm.expire_blockhash();

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RefreshAttestation {
            attester: env.attester.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefreshAttestation { root_hash: [6; 32], is_local: false, expires_at: 30_000 })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_success();
    let account: consortium_builder::state::CompanyAttestation = ctx.get_account(&attestation).unwrap();
    assert!(account.revoked);
    assert_eq!(account.root_hash, [6; 32]);
}

#[test]
fn revoke_attestation_rejects_non_config_attester() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attest_company(&mut ctx, &env, &company, true, 20_000);
    ctx.svm.expire_blockhash();
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RevokeAttestation {
            attester: env.admin.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RevokeAttestation {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_anchor_error("InvalidAttester");
}


#[test]
fn withdraw_before_seal_rejects_unsigned_member_and_non_member() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);

    let ix = withdraw_ix(&ctx, &env, &fixture, fixture.members[1].pubkey(), fixture.member_atas[1]);
    ctx.execute_instruction(ix, &[&fixture.members[1]]).unwrap().assert_anchor_error("NotSigned");
    ctx.svm.expire_blockhash();

    let outsider = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let outsider_ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &outsider).unwrap();
    let ix = withdraw_ix(&ctx, &env, &fixture, outsider.pubkey(), outsider_ata);
    ctx.execute_instruction(ix, &[&outsider]).unwrap().assert_anchor_error("NotMember");
}

#[test]
fn set_outcome_rejects_invalid_status_and_non_representative() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);

    set_outcome_as(&mut ctx, &fixture, &fixture.members[0], true).assert_anchor_error("InvalidStatus");
    ctx.svm.expire_blockhash();
    seal_consortium(&mut ctx, &env, &fixture);
    set_outcome_as(&mut ctx, &fixture, &fixture.members[1], true).assert_anchor_error("Unauthorized");
}

#[test]
fn distribute_payment_rejects_unawarded_status() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    seal_consortium(&mut ctx, &env, &fixture);
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, 10_000);

    execute_distribute_payment(&mut ctx, &env, &fixture, &payer, payer_ata, 1_000, [8; 32])
        .assert_anchor_error("InvalidStatus");
}

#[test]
fn distribute_payment_rejects_member_ata_with_wrong_mint() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    award_consortium(&mut ctx, &env, &fixture);
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, 10_000);
    let wrong_mint = ctx.svm.create_token_mint(&env.admin, 6).unwrap();
    let wrong_member_ata = ctx.svm.create_associated_token_account(&wrong_mint.pubkey(), &fixture.members[0]).unwrap();
    let member_atas = [wrong_member_ata, fixture.member_atas[1], fixture.member_atas[2]];

    let ix = distribute_payment_ix(&ctx, &env, &fixture, &payer, payer_ata, 1_000, [8; 32], &member_atas);
    ctx.execute_instruction(ix, &[&payer]).unwrap().assert_anchor_error("InvalidTokenAccount");
}

#[test]
fn pay_expense_rejects_non_representative() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let payee = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let payee_ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &payee).unwrap();
    let fixture = create_standard_consortium(&mut ctx, &env, 1_000, vec![payee.pubkey()]);
    award_consortium(&mut ctx, &env, &fixture);

    let ix = pay_expense_ix(&ctx, &env, &fixture, fixture.members[1].pubkey(), payee.pubkey(), payee_ata, 1, [1; 32]);
    ctx.execute_instruction(ix, &[&fixture.members[1]]).unwrap().assert_anchor_error("Unauthorized");
}

#[test]
fn release_fund_rejects_invalid_status() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    seal_consortium(&mut ctx, &env, &fixture);

    let ix = release_ix(&ctx, &env, &fixture, fixture.members[0].pubkey(), &fixture.member_atas);
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_anchor_error("InvalidStatus");
}

#[test]
fn refund_if_expired_rejects_invalid_status() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    seal_consortium(&mut ctx, &env, &fixture);
    let mut clock = ctx.svm.get_sysvar::<anchor_lang::solana_program::clock::Clock>();
    clock.unix_timestamp = fixture.deadline_ts + 1;
    ctx.svm.set_sysvar(&clock);
    ctx.svm.expire_blockhash();

    let ix = refund_ix(&ctx, &env, &fixture, env.admin.pubkey(), &fixture.member_atas);
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_anchor_error("InvalidStatus");
}


#[test]
fn attest_company_rejects_reinitialization() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attest_company(&mut ctx, &env, &company, true, 20_000);
    ctx.svm.expire_blockhash();
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::AttestCompany {
            attester: env.attester.pubkey(),
            config: env.config,
            authority: company.pubkey(),
            attestation,
            system_program: system_program::id(),
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::AttestCompany {
            root_hash: [1; 32],
            cuit_commitment: [2; 32],
            is_local: true,
            expires_at: 20_000,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_failure();
}

#[test]
fn sign_and_fund_rejects_insufficient_member_balance() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    let drain_target = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &env.admin).unwrap();
    let drain_ix = spl_token::instruction::transfer(
        &TOKEN_PROGRAM,
        &fixture.member_atas[0],
        &drain_target,
        &fixture.members[0].pubkey(),
        &[],
        150_000,
    ).unwrap();
    ctx.execute_instruction(drain_ix, &[&fixture.members[0]]).unwrap().assert_success();
    ctx.svm.assert_token_balance(&fixture.member_atas[0], 50_000);
    ctx.svm.expire_blockhash();

    sign_and_fund(&mut ctx, &env, &fixture, 0).assert_failure();
}

#[test]
fn withdraw_before_seal_rejects_sealed_consortium() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let fixture = create_standard_consortium(&mut ctx, &env, 0, vec![]);
    seal_consortium(&mut ctx, &env, &fixture);

    let ix = withdraw_ix(&ctx, &env, &fixture, fixture.members[0].pubkey(), fixture.member_atas[0]);
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_anchor_error("InvalidStatus");
}


#[test]
fn refresh_attestation_reissues_under_rotated_attester() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let company = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestation = attest_company(&mut ctx, &env, &company, true, 20_000);
    let replacement_attester = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::UpdateConfig {
            admin: env.admin.pubkey(),
            config: env.config,
            usdc_mint: env.usdc_mint.pubkey(),
            treasury: env.treasury,
            token_program: TOKEN_PROGRAM,
        })
        .args(consortium_builder::instruction::UpdateConfig {
            attester: replacement_attester.pubkey(),
            usdc_mint: env.usdc_mint.pubkey(),
            treasury: env.treasury,
            fee_bps: 50,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_success();
    ctx.svm.expire_blockhash();

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RefreshAttestation {
            attester: replacement_attester.pubkey(), config: env.config, authority: company.pubkey(), attestation,
            event_authority: event_authority(), program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefreshAttestation { root_hash: [6; 32], is_local: true, expires_at: 30_000 })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&replacement_attester]).unwrap().assert_success();
    let account: consortium_builder::state::CompanyAttestation = ctx.get_account(&attestation).unwrap();
    assert_eq!(account.issuer, replacement_attester.pubkey());
}
