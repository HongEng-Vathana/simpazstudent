-- PostgreSQL Database Schema for Student Payment Management System
-- Professional AI Training And Software Development Center

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(16) NOT NULL CHECK (role IN ('admin', 'student')),
  student_id VARCHAR(64),
  phone VARCHAR(32) NOT NULL DEFAULT '',
  telegram_chat_id VARCHAR(64) NOT NULL DEFAULT '',
  telegram_username VARCHAR(64) NOT NULL DEFAULT '',
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS telegram_verifications (
  token VARCHAR(128) PRIMARY KEY,
  phone VARCHAR(32) NOT NULL DEFAULT '',
  telegram_chat_id VARCHAR(64) NOT NULL DEFAULT '',
  telegram_username VARCHAR(64) NOT NULL DEFAULT '',
  first_name VARCHAR(120) NOT NULL DEFAULT '',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  consumed BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  student_id VARCHAR(64) PRIMARY KEY,
  student_name VARCHAR(120) NOT NULL,
  gender VARCHAR(16) NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  phone VARCHAR(32) NOT NULL DEFAULT '',
  class_group VARCHAR(80) NOT NULL,
  monthly_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (monthly_fee >= 0),
  registration_date VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('Active', 'Inactive')) DEFAULT 'Active',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  payment_id VARCHAR(64) PRIMARY KEY,
  student_id VARCHAR(64) NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  student_name VARCHAR(120) NOT NULL,
  month VARCHAR(8) NOT NULL CHECK (month IN ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')),
  year INTEGER NOT NULL CHECK (year >= 2000 AND year <= 2100),
  amount_paid NUMERIC(12, 2) NOT NULL CHECK (amount_paid > 0),
  payment_date VARCHAR(32) NOT NULL,
  payment_method VARCHAR(32) NOT NULL CHECK (payment_method IN ('Cash', 'Bank Transfer', 'ABA')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  school_name VARCHAR(200) NOT NULL DEFAULT 'Professional AI Training And Software Development Center',
  currency VARCHAR(16) NOT NULL DEFAULT 'USD',
  academic_year INTEGER NOT NULL DEFAULT 2026,
  default_monthly_fee NUMERIC(12, 2) NOT NULL DEFAULT 50,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_student_year ON payments(student_id, year);
CREATE INDEX IF NOT EXISTS idx_students_phone ON students(phone);
CREATE INDEX IF NOT EXISTS idx_users_student_id ON users(student_id);
