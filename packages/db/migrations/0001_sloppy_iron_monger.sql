ALTER TABLE "company_documents" ADD COLUMN "consent_at" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "company_documents" ADD COLUMN "uploaded_by" uuid;--> statement-breakpoint
ALTER TABLE "company_documents" ADD CONSTRAINT "company_documents_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;