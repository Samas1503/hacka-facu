// Schema Drizzle — docs/architecture/backend/base-de-datos.md §3–§4, §7.
import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import {
  ATTESTATION_STATUS,
  COMPANY_STATUS,
  CONSORTIUM_STATUS,
  DOC_REVIEW,
  DOC_TYPE,
  PAYMENT_STATUS,
  TX_KIND,
  USER_ROLE,
} from "./enums";

export const userRoleEnum = pgEnum("user_role", USER_ROLE);
export const companyStatusEnum = pgEnum("company_status", COMPANY_STATUS);
export const docTypeEnum = pgEnum("doc_type", DOC_TYPE);
export const docReviewEnum = pgEnum("doc_review", DOC_REVIEW);
export const attestationStatusEnum = pgEnum("attestation_status", ATTESTATION_STATUS);
export const consortiumStatusEnum = pgEnum("consortium_status", CONSORTIUM_STATUS);
export const paymentStatusEnum = pgEnum("payment_status", PAYMENT_STATUS);
export const txKindEnum = pgEnum("tx_kind", TX_KIND);

/** Capacidades de empresa (P1 matcheo) — misma forma que Capabilities en apps/web domain. */
export type CompanyCapabilities = {
  fleet?: { trucks?: number; machines?: number };
  certifications?: string[];
  experienceYears?: number;
  services?: string[];
};

/** Requisitos de pliego — misma forma que TenderRequirements en apps/web domain. */
export type TenderRequirements = {
  title?: string;
  miningCompany?: string;
  deadline?: string | null;
  requiredLocalBps?: number;
  minFleet?: { trucks: number; machines: number };
  requiredCertifications?: string[];
  requiredExperienceYears?: number;
  requiredServices?: string[];
  bidGuaranteePct?: number | null;
  estimatedAmountUsd?: number | null;
};

export type ExpensePayee = { wallet: string; label: string };

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  wallet: varchar("wallet", { length: 44 }).notNull().unique(),
  role: userRoleEnum("role").notNull().default("user"),
  displayName: text("display_name"),
  isDemoMinera: boolean("is_demo_minera").notNull().default(false),
  ...timestamps,
});

export const authNonces = pgTable(
  "auth_nonces",
  {
    nonce: text("nonce").primaryKey(),
    wallet: varchar("wallet", { length: 44 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_nonces_wallet_idx").on(t.wallet)],
);

export const companies = pgTable(
  "companies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    legalName: text("legal_name").notNull(),
    cuit: varchar("cuit", { length: 11 }).notNull().unique(),
    cuitCommitment: char("cuit_commitment", { length: 64 }),
    rubro: text("rubro"),
    isLocalJujuy: boolean("is_local_jujuy").notNull().default(false),
    capabilities: jsonb("capabilities").$type<CompanyCapabilities>().notNull().default({}),
    authorityWallet: varchar("authority_wallet", { length: 44 }),
    status: companyStatusEnum("status").notNull().default("PENDING_VERIFICATION"),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("companies_cuit_idx").on(t.cuit)],
);

export const companyMembers = pgTable(
  "company_members",
  {
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<"owner" | "member">().notNull().default("owner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.companyId, t.userId] })],
);

export const companyDocuments = pgTable(
  "company_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    docType: docTypeEnum("doc_type").notNull(),
    blobPath: text("blob_path").notNull(),
    iv: text("iv").notNull(),
    authTag: text("auth_tag").notNull(),
    fileSha256: char("file_sha256", { length: 64 }).notNull(),
    salt: char("salt", { length: 32 }).notNull(),
    saltedHash: char("salted_hash", { length: 64 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    issuedAt: date("issued_at"),
    expiresAt: date("expires_at"),
    review: docReviewEnum("review").notNull().default("PENDING"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("company_documents_company_id_idx").on(t.companyId)],
);

export const attestations = pgTable(
  "attestations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    attestationPda: varchar("attestation_pda", { length: 44 }).notNull(),
    rootHash: char("root_hash", { length: 64 }).notNull(),
    isLocal: boolean("is_local").notNull().default(false),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    issuerWallet: varchar("issuer_wallet", { length: 44 }).notNull(),
    status: attestationStatusEnum("status").notNull().default("ACTIVE"),
    txSignature: varchar("tx_signature", { length: 88 }),
    revokedReason: text("revoked_reason"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("attestations_company_active_idx")
      .on(t.companyId)
      .where(sql`${t.status} = 'ACTIVE'`),
  ],
);

export const tenders = pgTable("tenders", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  miningCompany: text("mining_company"),
  sourceUrl: text("source_url"),
  pdfBlobPath: text("pdf_blob_path"),
  rawTextBlobPath: text("raw_text_blob_path"),
  requirements: jsonb("requirements").$type<TenderRequirements>().notNull().default({}),
  deadline: timestamp("deadline", { withTimezone: true }),
  requiredLocalBps: smallint("required_local_bps").notNull().default(3000),
  aiModel: text("ai_model"),
  createdBy: uuid("created_by").references(() => users.id),
  ...timestamps,
});

export const consortia = pgTable("consortia", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  tenderId: uuid("tender_id").references(() => tenders.id),
  onchainId: bigint("onchain_id", { mode: "bigint" }),
  creatorWallet: varchar("creator_wallet", { length: 44 }),
  consortiumPda: varchar("consortium_pda", { length: 44 }),
  fundVault: varchar("fund_vault", { length: 44 }),
  representativeCompanyId: uuid("representative_company_id").references(() => companies.id),
  status: consortiumStatusEnum("status").notNull().default("DRAFT"),
  deadlineAt: timestamp("deadline_at", { withTimezone: true }),
  fundTotal: bigint("fund_total", { mode: "bigint" }).notNull().default(sql`0`),
  localShareBps: smallint("local_share_bps").notNull().default(0),
  bidGuaranteePolicy: text("bid_guarantee_policy"),
  reserveBps: smallint("reserve_bps").notNull().default(0),
  reserveVault: varchar("reserve_vault", { length: 44 }),
  expensePayees: jsonb("expense_payees").$type<ExpensePayee[]>().notNull().default([]),
  // Sin FK formal: relación circular con contract_drafts.
  contractDraftId: uuid("contract_draft_id"),
  contractHash: char("contract_hash", { length: 64 }),
  tenderRefHash: char("tender_ref_hash", { length: 64 }),
  createTx: varchar("create_tx", { length: 88 }),
  outcomeTx: varchar("outcome_tx", { length: 88 }),
  lastReconciledAt: timestamp("last_reconciled_at", { withTimezone: true }),
  ...timestamps,
});

export const consortiumMembers = pgTable(
  "consortium_members",
  {
    consortiumId: uuid("consortium_id")
      .notNull()
      .references(() => consortia.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    memberWallet: varchar("member_wallet", { length: 44 }).notNull(),
    shareBps: smallint("share_bps").notNull(),
    fundAmount: bigint("fund_amount", { mode: "bigint" }).notNull(),
    position: smallint("position").notNull(),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    signTx: varchar("sign_tx", { length: 88 }),
    deposited: bigint("deposited", { mode: "bigint" }).notNull().default(sql`0`),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    refundTx: varchar("refund_tx", { length: 88 }),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.consortiumId, t.companyId] }),
    index("consortium_members_member_wallet_idx").on(t.memberWallet),
  ],
);

export const contractDrafts = pgTable(
  "contract_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    consortiumId: uuid("consortium_id")
      .notNull()
      .references(() => consortia.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    contentMd: text("content_md").notNull(),
    pdfBlobPath: text("pdf_blob_path"),
    sha256: char("sha256", { length: 64 }),
    aiModel: text("ai_model"),
    promptVersion: text("prompt_version"),
    frozen: boolean("frozen").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("contract_drafts_consortium_version_uidx").on(t.consortiumId, t.version)],
);

export const contractApprovals = pgTable(
  "contract_approvals",
  {
    draftId: uuid("draft_id")
      .notNull()
      .references(() => contractDrafts.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.draftId, t.companyId] })],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    consortiumId: uuid("consortium_id")
      .notNull()
      .references(() => consortia.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    referenceHash: char("reference_hash", { length: 64 }).notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    feeAmount: bigint("fee_amount", { mode: "bigint" }).notNull().default(sql`0`),
    reserveAmount: bigint("reserve_amount", { mode: "bigint" }).notNull().default(sql`0`),
    payerWallet: varchar("payer_wallet", { length: 44 }).notNull(),
    status: paymentStatusEnum("status").notNull().default("PREPARED"),
    txSignature: varchar("tx_signature", { length: 88 }).unique(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    unique("payments_consortium_reference_hash_uidx").on(t.consortiumId, t.referenceHash),
    index("payments_consortium_id_idx").on(t.consortiumId),
  ],
);

export const paymentShares = pgTable(
  "payment_shares",
  {
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    memberWallet: varchar("member_wallet", { length: 44 }).notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.paymentId, t.companyId] })],
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    consortiumId: uuid("consortium_id")
      .notNull()
      .references(() => consortia.id, { onDelete: "cascade" }),
    payeeWallet: varchar("payee_wallet", { length: 44 }).notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    reference: text("reference").notNull(),
    referenceHash: char("reference_hash", { length: 64 }).notNull(),
    txSignature: varchar("tx_signature", { length: 88 }).notNull().unique(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("expenses_consortium_id_idx").on(t.consortiumId)],
);

export const txLog = pgTable(
  "tx_log",
  {
    signature: varchar("signature", { length: 88 }).primaryKey(),
    kind: txKindEnum("kind").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    slot: bigint("slot", { mode: "bigint" }),
    status: text("status").$type<"CONFIRMED" | "FAILED" | "MISMATCH">().notNull(),
    event: jsonb("event"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tx_log_entity_id_idx").on(t.entityId)],
);

export const reconciliationRuns = pgTable("reconciliation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  scope: text("scope").$type<"all" | "consortium" | "company">().notNull(),
  entityId: uuid("entity_id"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  checked: integer("checked").notNull().default(0),
  mismatches: integer("mismatches").notNull().default(0),
  report: jsonb("report"),
});

export const voiceSummaries = pgTable(
  "voice_summaries",
  {
    consortiumId: uuid("consortium_id")
      .notNull()
      .references(() => consortia.id, { onDelete: "cascade" }),
    contractHash: char("contract_hash", { length: 64 }).notNull(),
    blobPath: text("blob_path").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.consortiumId, t.contractHash] })],
);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorUserId: uuid("actor_user_id").references(() => users.id),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  data: jsonb("data"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  count: integer("count").notNull().default(1),
});

// --- Relations ---

export const usersRelations = relations(users, ({ many }) => ({
  companyMembers: many(companyMembers),
  createdCompanies: many(companies),
  createdTenders: many(tenders),
  createdDrafts: many(contractDrafts),
  contractApprovals: many(contractApprovals),
  reviewedDocuments: many(companyDocuments, { relationName: "documentReviewer" }),
  uploadedDocuments: many(companyDocuments, { relationName: "documentUploader" }),
}));

export const companiesRelations = relations(companies, ({ one, many }) => ({
  createdByUser: one(users, {
    fields: [companies.createdBy],
    references: [users.id],
  }),
  members: many(companyMembers),
  documents: many(companyDocuments),
  attestations: many(attestations),
  consortiumMemberships: many(consortiumMembers),
  representedConsortia: many(consortia),
  contractApprovals: many(contractApprovals),
  paymentShares: many(paymentShares),
}));

export const companyMembersRelations = relations(companyMembers, ({ one }) => ({
  company: one(companies, {
    fields: [companyMembers.companyId],
    references: [companies.id],
  }),
  user: one(users, {
    fields: [companyMembers.userId],
    references: [users.id],
  }),
}));

export const companyDocumentsRelations = relations(companyDocuments, ({ one }) => ({
  company: one(companies, {
    fields: [companyDocuments.companyId],
    references: [companies.id],
  }),
  reviewer: one(users, {
    fields: [companyDocuments.reviewedBy],
    references: [users.id],
    relationName: "documentReviewer",
  }),
  uploader: one(users, {
    fields: [companyDocuments.uploadedBy],
    references: [users.id],
    relationName: "documentUploader",
  }),
}));

export const attestationsRelations = relations(attestations, ({ one }) => ({
  company: one(companies, {
    fields: [attestations.companyId],
    references: [companies.id],
  }),
}));

export const tendersRelations = relations(tenders, ({ one, many }) => ({
  createdByUser: one(users, {
    fields: [tenders.createdBy],
    references: [users.id],
  }),
  consortia: many(consortia),
}));

export const consortiaRelations = relations(consortia, ({ one, many }) => ({
  tender: one(tenders, {
    fields: [consortia.tenderId],
    references: [tenders.id],
  }),
  representativeCompany: one(companies, {
    fields: [consortia.representativeCompanyId],
    references: [companies.id],
  }),
  members: many(consortiumMembers),
  drafts: many(contractDrafts),
  payments: many(payments),
  expenses: many(expenses),
  voiceSummaries: many(voiceSummaries),
}));

export const consortiumMembersRelations = relations(consortiumMembers, ({ one }) => ({
  consortium: one(consortia, {
    fields: [consortiumMembers.consortiumId],
    references: [consortia.id],
  }),
  company: one(companies, {
    fields: [consortiumMembers.companyId],
    references: [companies.id],
  }),
}));

export const contractDraftsRelations = relations(contractDrafts, ({ one, many }) => ({
  consortium: one(consortia, {
    fields: [contractDrafts.consortiumId],
    references: [consortia.id],
  }),
  createdByUser: one(users, {
    fields: [contractDrafts.createdBy],
    references: [users.id],
  }),
  approvals: many(contractApprovals),
}));

export const contractApprovalsRelations = relations(contractApprovals, ({ one }) => ({
  draft: one(contractDrafts, {
    fields: [contractApprovals.draftId],
    references: [contractDrafts.id],
  }),
  company: one(companies, {
    fields: [contractApprovals.companyId],
    references: [companies.id],
  }),
  user: one(users, {
    fields: [contractApprovals.userId],
    references: [users.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  consortium: one(consortia, {
    fields: [payments.consortiumId],
    references: [consortia.id],
  }),
  shares: many(paymentShares),
}));

export const paymentSharesRelations = relations(paymentShares, ({ one }) => ({
  payment: one(payments, {
    fields: [paymentShares.paymentId],
    references: [payments.id],
  }),
  company: one(companies, {
    fields: [paymentShares.companyId],
    references: [companies.id],
  }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  consortium: one(consortia, {
    fields: [expenses.consortiumId],
    references: [consortia.id],
  }),
}));

export const voiceSummariesRelations = relations(voiceSummaries, ({ one }) => ({
  consortium: one(consortia, {
    fields: [voiceSummaries.consortiumId],
    references: [consortia.id],
  }),
}));
