-- CreateTable
CREATE TABLE "google_drive_connections" (
    "school_id" UUID NOT NULL,
    "account_email" VARCHAR(320) NOT NULL,
    "refresh_token_ciphertext" BYTEA NOT NULL,
    "folder_id" VARCHAR(100),
    "folder_name" VARCHAR(300),
    "spreadsheet_id" VARCHAR(100),
    "invalid_at" TIMESTAMPTZ,
    "connected_by_id" UUID,
    "connected_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "google_drive_connections_pkey" PRIMARY KEY ("school_id")
);

-- CreateTable
CREATE TABLE "google_oauth_states" (
    "id" UUID NOT NULL,
    "state_hash" CHAR(64) NOT NULL,
    "school_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "google_oauth_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "google_drive_connections_connected_by_id_idx" ON "google_drive_connections"("connected_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "google_oauth_states_state_hash_key" ON "google_oauth_states"("state_hash");

-- CreateIndex
CREATE INDEX "google_oauth_states_school_id_idx" ON "google_oauth_states"("school_id");

-- CreateIndex
CREATE INDEX "google_oauth_states_user_id_idx" ON "google_oauth_states"("user_id");

-- CreateIndex
CREATE INDEX "google_oauth_states_expires_at_idx" ON "google_oauth_states"("expires_at");

-- AddForeignKey
ALTER TABLE "google_drive_connections" ADD CONSTRAINT "google_drive_connections_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_drive_connections" ADD CONSTRAINT "google_drive_connections_connected_by_id_fkey" FOREIGN KEY ("connected_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_oauth_states" ADD CONSTRAINT "google_oauth_states_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_oauth_states" ADD CONSTRAINT "google_oauth_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
