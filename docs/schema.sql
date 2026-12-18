-- Canonical schema. Apply with: cd core-service && npm run migrate
-- This script is idempotent; additive constraint migrations are handled by migrate.ts.
CREATE DATABASE IF NOT EXISTS banking_platform;
USE banking_platform;

CREATE TABLE IF NOT EXISTS customers (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updatedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_customers_email (email),
  KEY idx_customers_name (name),
  KEY idx_customers_mobile (mobile),
  KEY idx_customers_city_state (city, state),
  KEY idx_customers_status_created (status, createdAt)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS accounts (
  id INT NOT NULL AUTO_INCREMENT,
  customerId INT NOT NULL,
  accountNumber VARCHAR(32) NOT NULL,
  accountType VARCHAR(30) NOT NULL DEFAULT 'SAVINGS',
  balance DECIMAL(14,2) NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_accounts_number (accountNumber),
  KEY idx_accounts_customer (customerId),
  CONSTRAINT chk_accounts_balance_non_negative CHECK (balance >= 0),
  CONSTRAINT fk_accounts_customer FOREIGN KEY (customerId) REFERENCES customers (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transfers (
  id INT NOT NULL AUTO_INCREMENT,
  idempotencyKey VARCHAR(100) NOT NULL,
  fromAccountId INT NOT NULL,
  toAccountId INT NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  remarks VARCHAR(255) NULL,
  failureReason VARCHAR(255) NULL,
  initiatedBy VARCHAR(100) NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updatedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_transfers_idempotency (idempotencyKey),
  KEY idx_transfers_status_created (status, createdAt),
  KEY idx_transfers_from (fromAccountId),
  KEY idx_transfers_to (toAccountId),
  CONSTRAINT chk_transfers_amount_positive CHECK (amount > 0),
  CONSTRAINT fk_transfers_from FOREIGN KEY (fromAccountId) REFERENCES accounts (id),
  CONSTRAINT fk_transfers_to FOREIGN KEY (toAccountId) REFERENCES accounts (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transfer_audit (
  id INT NOT NULL AUTO_INCREMENT,
  transferId INT NOT NULL,
  action VARCHAR(40) NOT NULL,
  detail TEXT NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_audit_transfer (transferId),
  CONSTRAINT fk_audit_transfer FOREIGN KEY (transferId) REFERENCES transfers (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settlement_jobs (
  id INT NOT NULL AUTO_INCREMENT,
  jobKey VARCHAR(60) NOT NULL,
  runDate DATETIME NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'RUNNING',
  total INT NOT NULL DEFAULT 0,
  succeeded INT NOT NULL DEFAULT 0,
  failed INT NOT NULL DEFAULT 0,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_settlement_job_key (jobKey)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settlement_transactions (
  id INT NOT NULL AUTO_INCREMENT,
  jobId INT NOT NULL,
  transferId INT NOT NULL,
  attempt INT NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  error TEXT NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_settlement_tx_transfer_attempt (transferId, attempt),
  KEY idx_settlement_tx_job (jobId),
  KEY idx_settlement_tx_transfer (transferId),
  CONSTRAINT fk_settlement_tx_job FOREIGN KEY (jobId) REFERENCES settlement_jobs (id),
  CONSTRAINT fk_settlement_tx_transfer FOREIGN KEY (transferId) REFERENCES transfers (id)
) ENGINE=InnoDB;
