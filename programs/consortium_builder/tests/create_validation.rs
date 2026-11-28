mod common;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::system_program;
use anchor_litesvm::{Instruction, Signer, TestHelpers};
use common::*;
use consortium_builder::state::{CreateConsortiumArgs, MemberInput};

fn member(authority: Pubkey, share_bps: u16, fund_amount: u64) -> MemberInput {
    MemberInput { authority, share_bps, fund_amount }
}

fn create_ix(
    ctx: &anchor_litesvm::AnchorContext,
    env: &Env,
    creator: &anchor_litesvm::Keypair,
    args: CreateConsortiumArgs,
    attestations: &[Pubkey],
) -> Instruction {
    let (consortium, fund_vault, reserve_vault) = consortium_pdas(&creator.pubkey(), args.id);
    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::CreateConsortium {
            creator: creator.pubkey(),
            config: env.config,
            consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault,
            reserve_vault,
            token_program: TOKEN_PROGRAM,
            system_program: system_program::id(),
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::CreateConsortium { args })
        .instruction().unwrap();
    ix.accounts.extend(attestations.iter().map(|a| anchor_litesvm::AccountMeta::new_readonly(*a, false)));
    ix
}

fn args(id: u64, members: Vec<MemberInput>) -> CreateConsortiumArgs {
    CreateConsortiumArgs {
        id,
        members,
        representative_index: 0,
        contract_hash: [1; 32],
        tender_ref_hash: [2; 32],
        deadline_ts: 10_000,
        reserve_bps: 0,
        expense_payees: vec![],
    }
}

fn expect_create_error(
    ctx: &mut anchor_litesvm::AnchorContext,
    env: &Env,
    creator: &anchor_litesvm::Keypair,
    args: CreateConsortiumArgs,
    attestations: &[Pubkey],
    error: &str,
) {
    let ix = create_ix(ctx, env, creator, args, attestations);
    ctx.execute_instruction(ix, &[creator]).unwrap().assert_anchor_error(error);
    ctx.svm.expire_blockhash();
}

#[test]
fn create_consortium_rejects_invalid_shape_and_cascade_configuration() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let creator_pubkey = creator.pubkey();
    let other_pubkey = other.pubkey();

    expect_create_error(&mut ctx, &env, &creator, args(1, vec![member(creator_pubkey, 10_000, 1)]), &[], "TooFewMembers");
    expect_create_error(&mut ctx, &env, &creator, args(2, vec![member(creator_pubkey, 5_000, 1), member(creator_pubkey, 5_000, 1)]), &[], "DuplicateMember");
    expect_create_error(&mut ctx, &env, &creator, args(3, vec![member(creator_pubkey, 5_000, 1), member(other_pubkey, 4_999, 1)]), &[], "InvalidShares");
    expect_create_error(&mut ctx, &env, &creator, args(4, vec![member(creator_pubkey, 0, 1), member(other_pubkey, 10_000, 1)]), &[], "InvalidShares");
    expect_create_error(&mut ctx, &env, &creator, args(5, vec![member(creator_pubkey, 5_000, 0), member(other_pubkey, 5_000, 1)]), &[], "InvalidShares");
    expect_create_error(&mut ctx, &env, &creator, args(6, vec![member(other_pubkey, 5_000, 1), member(Pubkey::new_unique(), 5_000, 1)]), &[], "CreatorNotMember");

    let mut bad_representative = args(7, vec![member(creator_pubkey, 5_000, 1), member(other_pubkey, 5_000, 1)]);
    bad_representative.representative_index = 2;
    expect_create_error(&mut ctx, &env, &creator, bad_representative, &[], "InvalidShares");

    let mut bad_deadline = args(8, vec![member(creator_pubkey, 5_000, 1), member(other_pubkey, 5_000, 1)]);
    bad_deadline.deadline_ts = 0;
    expect_create_error(&mut ctx, &env, &creator, bad_deadline, &[], "InvalidDeadline");
    let mut far_deadline = args(9, vec![member(creator_pubkey, 5_000, 1), member(other_pubkey, 5_000, 1)]);
    far_deadline.deadline_ts = 31 * 24 * 60 * 60;
    expect_create_error(&mut ctx, &env, &creator, far_deadline, &[], "InvalidDeadline");

    let mut zero_hash = args(10, vec![member(creator_pubkey, 5_000, 1), member(other_pubkey, 5_000, 1)]);
    zero_hash.contract_hash = [0; 32];
    expect_create_error(&mut ctx, &env, &creator, zero_hash, &[], "InvalidHash");

    let valid_members = || vec![member(creator_pubkey, 5_000, 1), member(other_pubkey, 5_000, 1)];
    let mut high_reserve = args(11, valid_members());
    high_reserve.reserve_bps = 3_001;
    expect_create_error(&mut ctx, &env, &creator, high_reserve, &[], "ReserveTooHigh");
    let mut many_payees = args(12, valid_members());
    many_payees.expense_payees = (0..5).map(|_| Pubkey::new_unique()).collect();
    expect_create_error(&mut ctx, &env, &creator, many_payees, &[], "TooManyPayees");
    let payee = Pubkey::new_unique();
    let mut duplicate_payees = args(13, valid_members());
    duplicate_payees.expense_payees = vec![payee, payee];
    expect_create_error(&mut ctx, &env, &creator, duplicate_payees, &[], "DuplicatePayee");
    let mut missing_payees = args(14, valid_members());
    missing_payees.reserve_bps = 1;
    expect_create_error(&mut ctx, &env, &creator, missing_payees, &[], "MissingPayees");
    expect_create_error(&mut ctx, &env, &creator, args(15, valid_members()), &[], "AttestationMismatch");

    let nine_members = (0..9).map(|i| {
        let authority = if i == 0 { creator_pubkey } else { Pubkey::new_unique() };
        member(authority, if i == 0 { 2_000 } else { 1_000 }, 1)
    }).collect();
    expect_create_error(&mut ctx, &env, &creator, args(16, nine_members), &[], "TooManyMembers");
}

#[test]
fn create_consortium_rejects_insufficient_local_share() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestations = vec![
        attest_company(&mut ctx, &env, &creator, false, 20_000),
        attest_company(&mut ctx, &env, &other, false, 20_000),
    ];
    ctx.svm.expire_blockhash();
    expect_create_error(
        &mut ctx,
        &env,
        &creator,
        args(77, vec![member(creator.pubkey(), 5_000, 1), member(other.pubkey(), 5_000, 1)]),
        &attestations,
        "InsufficientLocalShare",
    );
}

#[test]
fn create_consortium_rejects_attestations_out_of_order() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestations = vec![
        attest_company(&mut ctx, &env, &creator, true, 20_000),
        attest_company(&mut ctx, &env, &other, true, 20_000),
    ];
    ctx.svm.expire_blockhash();
    let reversed = [attestations[1], attestations[0]];
    expect_create_error(
        &mut ctx,
        &env,
        &creator,
        args(101, vec![member(creator.pubkey(), 5_000, 1), member(other.pubkey(), 5_000, 1)]),
        &reversed,
        "AttestationMismatch",
    );
}

#[test]
fn create_consortium_rejects_attestation_expiring_before_deadline() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestations = vec![
        attest_company(&mut ctx, &env, &creator, true, 20_000),
        attest_company(&mut ctx, &env, &other, true, 10_000),
    ];
    ctx.svm.expire_blockhash();
    expect_create_error(
        &mut ctx,
        &env,
        &creator,
        args(102, vec![member(creator.pubkey(), 5_000, 1), member(other.pubkey(), 5_000, 1)]),
        &attestations,
        "AttestationExpired",
    );
}

#[test]
fn create_consortium_rejects_revoked_attestation() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestations = vec![
        attest_company(&mut ctx, &env, &creator, true, 20_000),
        attest_company(&mut ctx, &env, &other, true, 20_000),
    ];
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::RevokeAttestation {
            attester: env.attester.pubkey(),
            config: env.config,
            authority: other.pubkey(),
            attestation: attestations[1],
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RevokeAttestation {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_success();
    ctx.svm.expire_blockhash();
    expect_create_error(
        &mut ctx,
        &env,
        &creator,
        args(103, vec![member(creator.pubkey(), 5_000, 1), member(other.pubkey(), 5_000, 1)]),
        &attestations,
        "AttestationRevoked",
    );
}

#[test]
fn create_consortium_rejects_attestation_from_stale_issuer() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestations = vec![
        attest_company(&mut ctx, &env, &creator, true, 20_000),
        attest_company(&mut ctx, &env, &other, true, 20_000),
    ];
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
    expect_create_error(
        &mut ctx,
        &env,
        &creator,
        args(104, vec![member(creator.pubkey(), 5_000, 1), member(other.pubkey(), 5_000, 1)]),
        &attestations,
        "InvalidAttester",
    );
}


#[test]
fn create_consortium_rejects_attestation_with_wrong_discriminator() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestations = vec![
        attest_company(&mut ctx, &env, &creator, true, 20_000),
        attest_company(&mut ctx, &env, &other, true, 20_000),
    ];
    let mut corrupted = ctx.svm.get_account(&attestations[0]).unwrap();
    corrupted.data[0] ^= 1;
    ctx.svm.set_account(attestations[0], corrupted).unwrap();
    ctx.svm.expire_blockhash();
    expect_create_error(
        &mut ctx,
        &env,
        &creator,
        args(105, vec![member(creator.pubkey(), 5_000, 1), member(other.pubkey(), 5_000, 1)]),
        &attestations,
        "AttestationMismatch",
    );
}

#[test]
fn create_consortium_rejects_attestation_with_wrong_owner() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);
    let creator = ctx.svm.create_funded_account(5_000_000_000).unwrap();
    let other = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let attestations = vec![
        attest_company(&mut ctx, &env, &creator, true, 20_000),
        attest_company(&mut ctx, &env, &other, true, 20_000),
    ];
    let mut corrupted = ctx.svm.get_account(&attestations[0]).unwrap();
    corrupted.owner = system_program::id();
    ctx.svm.set_account(attestations[0], corrupted).unwrap();
    ctx.svm.expire_blockhash();
    expect_create_error(
        &mut ctx,
        &env,
        &creator,
        args(106, vec![member(creator.pubkey(), 5_000, 1), member(other.pubkey(), 5_000, 1)]),
        &attestations,
        "AttestationMismatch",
    );
}
