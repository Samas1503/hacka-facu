#![allow(dead_code)]
use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::system_program;
use anchor_litesvm::{AnchorContext, AnchorLiteSVM, Signer, TestHelpers};
use anchor_spl::token;
use consortium_builder::state::{ConsortiumStatus, CreateConsortiumArgs, MemberInput};

pub const TOKEN_PROGRAM: Pubkey = token::ID;

pub fn test_ctx() -> AnchorContext {
    AnchorLiteSVM::build_with_program(
        consortium_builder::ID,
        include_bytes!("../../../../target/deploy/consortium_builder.so"),
    )
}

pub fn event_authority() -> Pubkey {
    consortium_builder::EVENT_AUTHORITY_AND_BUMP.0
}

pub struct Env {
    pub admin: anchor_litesvm::Keypair,
    pub attester: anchor_litesvm::Keypair,
    pub usdc_mint: anchor_litesvm::Keypair,
    pub treasury: Pubkey,
    pub config: Pubkey,
}

pub fn setup_env(ctx: &mut AnchorContext) -> Env {
    let admin = ctx.svm.create_funded_account(20_000_000_000).unwrap();
    let attester = ctx.svm.create_funded_account(2_000_000_000).unwrap();
    let treasury_owner = ctx.svm.create_funded_account(2_000_000_000).unwrap();
    let usdc_mint = ctx.svm.create_token_mint(&admin, 6).unwrap();
    let treasury = ctx.svm.create_associated_token_account(&usdc_mint.pubkey(), &treasury_owner).unwrap();
    let (config, _) = Pubkey::find_program_address(&[b"config"], &consortium_builder::ID);
    Env { admin, attester, usdc_mint, treasury, config }
}

pub fn initialize_config(ctx: &mut AnchorContext, env: &Env) {
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::InitializeConfig {
            admin: env.admin.pubkey(),
            config: env.config,
            usdc_mint: env.usdc_mint.pubkey(),
            treasury: env.treasury,
            token_program: TOKEN_PROGRAM,
            system_program: system_program::id(),
        })
        .args(consortium_builder::instruction::InitializeConfig {
            attester: env.attester.pubkey(),
            usdc_mint: env.usdc_mint.pubkey(),
            treasury: env.treasury,
            fee_bps: 50,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.admin]).unwrap().assert_success();
}

pub fn attestation_pda(authority: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[b"attestation", authority.as_ref()], &consortium_builder::ID).0
}

pub fn attest_company(ctx: &mut AnchorContext, env: &Env, authority: &anchor_litesvm::Keypair, is_local: bool, expires_at: i64) -> Pubkey {
    let attestation = attestation_pda(&authority.pubkey());
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::AttestCompany {
            attester: env.attester.pubkey(),
            config: env.config,
            authority: authority.pubkey(),
            attestation,
            system_program: system_program::id(),
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::AttestCompany {
            root_hash: [7; 32],
            cuit_commitment: [8; 32],
            is_local,
            expires_at,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&env.attester]).unwrap().assert_success();
    attestation
}

pub struct MemberSpec {
    pub share_bps: u16,
    pub fund_amount: u64,
    pub is_local: bool,
}

pub struct ConsortiumFixture {
    pub consortium: Pubkey,
    pub fund_vault: Pubkey,
    pub reserve_vault: Pubkey,
    pub members: Vec<anchor_litesvm::Keypair>,
    pub member_atas: Vec<Pubkey>,
    pub attestations: Vec<Pubkey>,
    pub deadline_ts: i64,
}

pub fn consortium_pdas(creator: &Pubkey, id: u64) -> (Pubkey, Pubkey, Pubkey) {
    let consortium = Pubkey::find_program_address(
        &[b"consortium", creator.as_ref(), id.to_le_bytes().as_ref()],
        &consortium_builder::ID,
    ).0;
    let fund_vault = Pubkey::find_program_address(&[b"fund_vault", consortium.as_ref()], &consortium_builder::ID).0;
    let reserve_vault = Pubkey::find_program_address(&[b"reserve_vault", consortium.as_ref()], &consortium_builder::ID).0;
    (consortium, fund_vault, reserve_vault)
}

pub fn create_standard_consortium(ctx: &mut AnchorContext, env: &Env, reserve_bps: u16, payees: Vec<Pubkey>) -> ConsortiumFixture {
    create_consortium_with_config(
        ctx,
        env,
        42,
        reserve_bps,
        payees,
        &[
            MemberSpec { share_bps: 4_000, fund_amount: 100_000, is_local: true },
            MemberSpec { share_bps: 3_000, fund_amount: 80_000, is_local: false },
            MemberSpec { share_bps: 3_000, fund_amount: 70_000, is_local: true },
        ],
    )
}

pub fn max_member_specs() -> Vec<MemberSpec> {
    vec![
        MemberSpec { share_bps: 2_000, fund_amount: 100_000, is_local: true },
        MemberSpec { share_bps: 1_500, fund_amount: 95_000, is_local: true },
        MemberSpec { share_bps: 1_500, fund_amount: 90_000, is_local: false },
        MemberSpec { share_bps: 1_250, fund_amount: 85_000, is_local: true },
        MemberSpec { share_bps: 1_250, fund_amount: 80_000, is_local: false },
        MemberSpec { share_bps: 1_000, fund_amount: 75_000, is_local: false },
        MemberSpec { share_bps: 1_000, fund_amount: 70_000, is_local: true },
        MemberSpec { share_bps: 500, fund_amount: 65_000, is_local: false },
    ]
}

fn prepare_consortium_accounts_inner<F>(
    ctx: &mut AnchorContext,
    env: &Env,
    id: u64,
    member_specs: &[MemberSpec],
    mut member_factory: F,
) -> ConsortiumFixture
where
    F: FnMut(&mut AnchorContext, usize) -> anchor_litesvm::Keypair,
{
    let mut members = Vec::new();
    let mut member_atas = Vec::new();
    let mut attestations = Vec::new();
    for i in 0..member_specs.len() {
        let member = member_factory(ctx, i);
        let ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &member).unwrap();
        ctx.svm.mint_to(&env.usdc_mint.pubkey(), &ata, &env.admin, member_specs[i].fund_amount * 2).unwrap();
        attestations.push(attest_company(ctx, env, &member, member_specs[i].is_local, 20_000));
        members.push(member);
        member_atas.push(ata);
    }
    let creator = members[0].pubkey();
    let (consortium, fund_vault, reserve_vault) = consortium_pdas(&creator, id);
    ConsortiumFixture { consortium, fund_vault, reserve_vault, members, member_atas, attestations, deadline_ts: 10_000 }
}

pub fn prepare_consortium_accounts(
    ctx: &mut AnchorContext,
    env: &Env,
    id: u64,
    member_specs: &[MemberSpec],
) -> ConsortiumFixture {
    prepare_consortium_accounts_inner(ctx, env, id, member_specs, |ctx, _| {
        ctx.svm.create_funded_account(3_000_000_000).unwrap()
    })
}

pub fn prepare_deterministic_consortium_accounts(
    ctx: &mut AnchorContext,
    env: &Env,
    id: u64,
    member_specs: &[MemberSpec],
) -> ConsortiumFixture {
    prepare_consortium_accounts_inner(ctx, env, id, member_specs, |ctx, index| {
        let member = anchor_litesvm::Keypair::new_from_array([40 + index as u8; 32]);
        ctx.svm.airdrop(&member.pubkey(), 3_000_000_000).unwrap();
        member
    })
}

pub fn build_create_consortium_ix(
    ctx: &AnchorContext,
    env: &Env,
    fixture: &ConsortiumFixture,
    id: u64,
    reserve_bps: u16,
    payees: Vec<Pubkey>,
    member_specs: &[MemberSpec],
) -> anchor_litesvm::Instruction {
    let creator = fixture.members[0].pubkey();
    let args = CreateConsortiumArgs {
        id,
        members: fixture.members.iter().enumerate().map(|(i, member)| MemberInput {
            authority: member.pubkey(),
            share_bps: member_specs[i].share_bps,
            fund_amount: member_specs[i].fund_amount,
        }).collect(),
        representative_index: 0,
        contract_hash: [1; 32],
        tender_ref_hash: [2; 32],
        deadline_ts: fixture.deadline_ts,
        reserve_bps,
        expense_payees: payees,
    };
    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::CreateConsortium {
            creator,
            config: env.config,
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault,
            reserve_vault: fixture.reserve_vault,
            token_program: TOKEN_PROGRAM,
            system_program: system_program::id(),
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::CreateConsortium { args })
        .instruction().unwrap();
    ix.accounts.extend(fixture.attestations.iter().map(|a| anchor_litesvm::AccountMeta::new_readonly(*a, false)));
    ix
}

pub fn create_consortium_with_config(
    ctx: &mut AnchorContext,
    env: &Env,
    id: u64,
    reserve_bps: u16,
    payees: Vec<Pubkey>,
    member_specs: &[MemberSpec],
) -> ConsortiumFixture {
    let fixture = prepare_consortium_accounts(ctx, env, id, member_specs);
    let ix = build_create_consortium_ix(ctx, env, &fixture, id, reserve_bps, payees, member_specs);
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();
    fixture
}

pub fn create_deterministic_consortium_with_config(
    ctx: &mut AnchorContext,
    env: &Env,
    id: u64,
    reserve_bps: u16,
    payees: Vec<Pubkey>,
    member_specs: &[MemberSpec],
) -> ConsortiumFixture {
    let fixture = prepare_deterministic_consortium_accounts(ctx, env, id, member_specs);
    let ix = build_create_consortium_ix(ctx, env, &fixture, id, reserve_bps, payees, member_specs);
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap().assert_success();
    fixture
}

pub fn sign_and_fund(ctx: &mut AnchorContext, env: &Env, fixture: &ConsortiumFixture, index: usize) -> anchor_litesvm::TransactionResult {
    let member = &fixture.members[index];
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SignAndFund {
            member: member.pubkey(),
            config: env.config,
            consortium: fixture.consortium,
            attestation: fixture.attestations[index],
            usdc_mint: env.usdc_mint.pubkey(),
            member_ata: fixture.member_atas[index],
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SignAndFund {})
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[member]).unwrap()
}

pub fn payment_receipt_pda(consortium: Pubkey, reference_hash: &[u8; 32]) -> Pubkey {
    Pubkey::find_program_address(
        &[b"payment", consortium.as_ref(), reference_hash.as_ref()],
        &consortium_builder::ID,
    ).0
}

pub fn set_outcome(ctx: &mut AnchorContext, fixture: &ConsortiumFixture, awarded: bool) -> anchor_litesvm::TransactionResult {
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SetOutcome {
            representative: fixture.members[0].pubkey(),
            consortium: fixture.consortium,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SetOutcome { awarded })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&fixture.members[0]]).unwrap()
}

pub fn seal_consortium(ctx: &mut AnchorContext, env: &Env, fixture: &ConsortiumFixture) {
    for index in 0..fixture.members.len() {
        sign_and_fund(ctx, env, fixture, index).assert_success();
    }
}

pub fn award_consortium(ctx: &mut AnchorContext, env: &Env, fixture: &ConsortiumFixture) {
    seal_consortium(ctx, env, fixture);
    set_outcome(ctx, fixture, true).assert_success();
}

pub fn distribute_payment_ix(
    ctx: &anchor_litesvm::AnchorContext,
    env: &Env,
    fixture: &ConsortiumFixture,
    payer: &anchor_litesvm::Keypair,
    payer_ata: Pubkey,
    amount: u64,
    reference_hash: [u8; 32],
    member_atas: &[Pubkey],
) -> anchor_litesvm::Instruction {
    let receipt = payment_receipt_pda(fixture.consortium, &reference_hash);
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
        .args(consortium_builder::instruction::DistributePayment { amount, reference_hash })
        .instruction().unwrap();
    ix.accounts.extend(member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ix
}


pub fn set_outcome_as(
    ctx: &mut AnchorContext,
    fixture: &ConsortiumFixture,
    representative: &anchor_litesvm::Keypair,
    awarded: bool,
) -> anchor_litesvm::TransactionResult {
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::SetOutcome {
            representative: representative.pubkey(),
            consortium: fixture.consortium,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::SetOutcome { awarded })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[representative]).unwrap()
}

pub fn withdraw_ix(
    ctx: &anchor_litesvm::AnchorContext,
    env: &Env,
    fixture: &ConsortiumFixture,
    member: Pubkey,
    member_ata: Pubkey,
) -> anchor_litesvm::Instruction {
    ctx.program()
        .accounts(consortium_builder::accounts::WithdrawBeforeSeal {
            member,
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            member_ata,
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::WithdrawBeforeSeal {})
        .instruction().unwrap()
}

pub fn refund_ix(
    ctx: &anchor_litesvm::AnchorContext,
    env: &Env,
    fixture: &ConsortiumFixture,
    executor: Pubkey,
    member_atas: &[Pubkey],
) -> anchor_litesvm::Instruction {
    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::RefundIfExpired {
            executor,
            consortium: fixture.consortium,
            usdc_mint: env.usdc_mint.pubkey(),
            fund_vault: fixture.fund_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::RefundIfExpired {})
        .instruction().unwrap();
    ix.accounts.extend(member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ix
}

pub fn release_ix(
    ctx: &anchor_litesvm::AnchorContext,
    env: &Env,
    fixture: &ConsortiumFixture,
    executor: Pubkey,
    member_atas: &[Pubkey],
) -> anchor_litesvm::Instruction {
    let mut ix = ctx.program()
        .accounts(consortium_builder::accounts::ReleaseFund {
            executor,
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
    ix.accounts.extend(member_atas.iter().map(|ata| anchor_litesvm::AccountMeta::new(*ata, false)));
    ix
}

pub fn pay_expense_ix(
    ctx: &anchor_litesvm::AnchorContext,
    env: &Env,
    fixture: &ConsortiumFixture,
    representative: Pubkey,
    payee: Pubkey,
    payee_ata: Pubkey,
    amount: u64,
    expense_ref_hash: [u8; 32],
) -> anchor_litesvm::Instruction {
    ctx.program()
        .accounts(consortium_builder::accounts::PayExpense {
            representative,
            consortium: fixture.consortium,
            payee,
            usdc_mint: env.usdc_mint.pubkey(),
            payee_ata,
            reserve_vault: fixture.reserve_vault,
            token_program: TOKEN_PROGRAM,
            event_authority: event_authority(),
            program: consortium_builder::ID,
        })
        .args(consortium_builder::instruction::PayExpense { amount, expense_ref_hash })
        .instruction().unwrap()
}

pub fn execute_distribute_payment(
    ctx: &mut AnchorContext,
    env: &Env,
    fixture: &ConsortiumFixture,
    payer: &anchor_litesvm::Keypair,
    payer_ata: Pubkey,
    amount: u64,
    reference_hash: [u8; 32],
) -> anchor_litesvm::TransactionResult {
    let ix = distribute_payment_ix(ctx, env, fixture, payer, payer_ata, amount, reference_hash, &fixture.member_atas);
    ctx.execute_instruction(ix, &[payer]).unwrap()
}

pub fn funded_token_account(
    ctx: &mut AnchorContext,
    env: &Env,
    amount: u64,
) -> (anchor_litesvm::Keypair, Pubkey) {
    let owner = ctx.svm.create_funded_account(3_000_000_000).unwrap();
    let ata = ctx.svm.create_associated_token_account(&env.usdc_mint.pubkey(), &owner).unwrap();
    ctx.svm.mint_to(&env.usdc_mint.pubkey(), &ata, &env.admin, amount).unwrap();
    (owner, ata)
}

pub fn consortium_status(ctx: &AnchorContext, consortium: Pubkey) -> ConsortiumStatus {
    let account: consortium_builder::state::Consortium = ctx.get_account(&consortium).unwrap();
    account.status
}
