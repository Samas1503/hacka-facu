CREATE TYPE "public"."attestation_status" AS ENUM('ACTIVE', 'REVOKED', 'EXPIRED', 'SUPERSEDED');--> statement-breakpoint
CREATE TYPE "public"."company_status" AS ENUM('UNCLAIMED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'REVOKED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."consortium_status" AS ENUM('DRAFT', 'OPEN', 'SEALED', 'AWARDED', 'LOST', 'REFUNDED', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."doc_review" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."doc_type" AS ENUM('AFIP_LIBRE_DEUDA', 'ART', 'REG_290', 'ISO', 'ESTATUTO', 'SEGURO', 'FLOTA', 'OTRO');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('PREPARED', 'CONFIRMED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."tx_kind" AS ENUM('ATTEST', 'REFRESH_ATTEST', 'REVOKE_ATTEST', 'CREATE_CONSORTIUM', 'SIGN_AND_FUND', 'WITHDRAW', 'REFUND_EXPIRED', 'SET_OUTCOME', 'RELEASE_FUND', 'DISTRIBUTE_PAYMENT', 'PAY_EXPENSE', 'FAUCET');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'attester');--> statement-breakpoint
CREATE TABLE "attestations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"attestation_pda" varchar(44) NOT NULL,
	"root_hash" char(64) NOT NULL,
	"is_local" boolean DEFAULT false NOT NULL,
	"issued_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"issuer_wallet" varchar(44) NOT NULL,
	"status" "attestation_status" DEFAULT 'ACTIVE' NOT NULL,
	"tx_signature" varchar(88),
	"revoked_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid,
	"data" jsonb,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_nonces" (
	"nonce" text PRIMARY KEY NOT NULL,
	"wallet" varchar(44) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_name" text NOT NULL,
	"cuit" varchar(11) NOT NULL,
	"cuit_commitment" char(64),
	"rubro" text,
	"is_local_jujuy" boolean DEFAULT false NOT NULL,
	"capabilities" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"authority_wallet" varchar(44),
	"status" "company_status" DEFAULT 'PENDING_VERIFICATION' NOT NULL,
	"consent_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "companies_cuit_unique" UNIQUE("cuit")
);
--> statement-breakpoint
CREATE TABLE "company_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"doc_type" "doc_type" NOT NULL,
	"blob_path" text NOT NULL,
	"iv" text NOT NULL,
	"auth_tag" text NOT NULL,
	"file_sha256" char(64) NOT NULL,
	"salt" char(32) NOT NULL,
	"salted_hash" char(64) NOT NULL,
	"size_bytes" integer NOT NULL,
	"issued_at" date,
	"expires_at" date,
	"review" "doc_review" DEFAULT 'PENDING' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_members" (
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'owner' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_members_company_id_user_id_pk" PRIMARY KEY("company_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "consortia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"tender_id" uuid,
	"onchain_id" bigint,
	"creator_wallet" varchar(44),
	"consortium_pda" varchar(44),
	"fund_vault" varchar(44),
	"representative_company_id" uuid,
	"status" "consortium_status" DEFAULT 'DRAFT' NOT NULL,
	"deadline_at" timestamp with time zone,
	"fund_total" bigint DEFAULT 0 NOT NULL,
	"local_share_bps" smallint DEFAULT 0 NOT NULL,
	"bid_guarantee_policy" text,
	"reserve_bps" smallint DEFAULT 0 NOT NULL,
	"reserve_vault" varchar(44),
	"expense_payees" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"contract_draft_id" uuid,
	"contract_hash" char(64),
	"tender_ref_hash" char(64),
	"create_tx" varchar(88),
	"outcome_tx" varchar(88),
	"last_reconciled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consortium_members" (
	"consortium_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"member_wallet" varchar(44) NOT NULL,
	"share_bps" smallint NOT NULL,
	"fund_amount" bigint NOT NULL,
	"position" smallint NOT NULL,
	"signed_at" timestamp with time zone,
	"sign_tx" varchar(88),
	"deposited" bigint DEFAULT 0 NOT NULL,
	"refunded_at" timestamp with time zone,
	"refund_tx" varchar(88),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consortium_members_consortium_id_company_id_pk" PRIMARY KEY("consortium_id","company_id")
);
--> statement-breakpoint
CREATE TABLE "contract_approvals" (
	"draft_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_approvals_draft_id_company_id_pk" PRIMARY KEY("draft_id","company_id")
);
--> statement-breakpoint
CREATE TABLE "contract_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consortium_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"content_md" text NOT NULL,
	"pdf_blob_path" text,
	"sha256" char(64),
	"ai_model" text,
	"prompt_version" text,
	"frozen" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_drafts_consortium_version_uidx" UNIQUE("consortium_id","version")
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consortium_id" uuid NOT NULL,
	"payee_wallet" varchar(44) NOT NULL,
	"amount" bigint NOT NULL,
	"reference" text NOT NULL,
	"reference_hash" char(64) NOT NULL,
	"tx_signature" varchar(88) NOT NULL,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_tx_signature_unique" UNIQUE("tx_signature")
);
--> statement-breakpoint
CREATE TABLE "payment_shares" (
	"payment_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"member_wallet" varchar(44) NOT NULL,
	"amount" bigint NOT NULL,
	CONSTRAINT "payment_shares_payment_id_company_id_pk" PRIMARY KEY("payment_id","company_id")
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consortium_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"reference_hash" char(64) NOT NULL,
	"amount" bigint NOT NULL,
	"fee_amount" bigint DEFAULT 0 NOT NULL,
	"reserve_amount" bigint DEFAULT 0 NOT NULL,
	"payer_wallet" varchar(44) NOT NULL,
	"status" "payment_status" DEFAULT 'PREPARED' NOT NULL,
	"tx_signature" varchar(88),
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_tx_signature_unique" UNIQUE("tx_signature"),
	CONSTRAINT "payments_consortium_reference_hash_uidx" UNIQUE("consortium_id","reference_hash")
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL,
	"count" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reconciliation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"entity_id" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"checked" integer DEFAULT 0 NOT NULL,
	"mismatches" integer DEFAULT 0 NOT NULL,
	"report" jsonb
);
--> statement-breakpoint
CREATE TABLE "tenders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"mining_company" text,
	"source_url" text,
	"pdf_blob_path" text,
	"raw_text_blob_path" text,
	"requirements" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"deadline" timestamp with time zone,
	"required_local_bps" smallint DEFAULT 3000 NOT NULL,
	"ai_model" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tx_log" (
	"signature" varchar(88) PRIMARY KEY NOT NULL,
	"kind" "tx_kind" NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"slot" bigint,
	"status" text NOT NULL,
	"event" jsonb,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wallet" varchar(44) NOT NULL,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"display_name" text,
	"is_demo_minera" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_wallet_unique" UNIQUE("wallet")
);
--> statement-breakpoint
CREATE TABLE "voice_summaries" (
	"consortium_id" uuid NOT NULL,
	"contract_hash" char(64) NOT NULL,
	"blob_path" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voice_summaries_consortium_id_contract_hash_pk" PRIMARY KEY("consortium_id","contract_hash")
);
--> statement-breakpoint
ALTER TABLE "attestations" ADD CONSTRAINT "attestations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_documents" ADD CONSTRAINT "company_documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_documents" ADD CONSTRAINT "company_documents_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consortia" ADD CONSTRAINT "consortia_tender_id_tenders_id_fk" FOREIGN KEY ("tender_id") REFERENCES "public"."tenders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consortia" ADD CONSTRAINT "consortia_representative_company_id_companies_id_fk" FOREIGN KEY ("representative_company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consortium_members" ADD CONSTRAINT "consortium_members_consortium_id_consortia_id_fk" FOREIGN KEY ("consortium_id") REFERENCES "public"."consortia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consortium_members" ADD CONSTRAINT "consortium_members_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_approvals" ADD CONSTRAINT "contract_approvals_draft_id_contract_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."contract_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_approvals" ADD CONSTRAINT "contract_approvals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_approvals" ADD CONSTRAINT "contract_approvals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_drafts" ADD CONSTRAINT "contract_drafts_consortium_id_consortia_id_fk" FOREIGN KEY ("consortium_id") REFERENCES "public"."consortia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_drafts" ADD CONSTRAINT "contract_drafts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_consortium_id_consortia_id_fk" FOREIGN KEY ("consortium_id") REFERENCES "public"."consortia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_shares" ADD CONSTRAINT "payment_shares_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_shares" ADD CONSTRAINT "payment_shares_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_consortium_id_consortia_id_fk" FOREIGN KEY ("consortium_id") REFERENCES "public"."consortia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenders" ADD CONSTRAINT "tenders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tx_log" ADD CONSTRAINT "tx_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_summaries" ADD CONSTRAINT "voice_summaries_consortium_id_consortia_id_fk" FOREIGN KEY ("consortium_id") REFERENCES "public"."consortia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attestations_company_active_idx" ON "attestations" USING btree ("company_id") WHERE "attestations"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "auth_nonces_wallet_idx" ON "auth_nonces" USING btree ("wallet");--> statement-breakpoint
CREATE INDEX "companies_cuit_idx" ON "companies" USING btree ("cuit");--> statement-breakpoint
CREATE INDEX "company_documents_company_id_idx" ON "company_documents" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "consortium_members_member_wallet_idx" ON "consortium_members" USING btree ("member_wallet");--> statement-breakpoint
CREATE INDEX "expenses_consortium_id_idx" ON "expenses" USING btree ("consortium_id");--> statement-breakpoint
CREATE INDEX "payments_consortium_id_idx" ON "payments" USING btree ("consortium_id");--> statement-breakpoint
CREATE INDEX "tx_log_entity_id_idx" ON "tx_log" USING btree ("entity_id");