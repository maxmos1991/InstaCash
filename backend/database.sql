CREATE DATABASE IF NOT EXISTS instacash_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE instacash_db;

CREATE TABLE settings (
    id INT PRIMARY KEY DEFAULT 1,
    site_status ENUM('open', 'closed') DEFAULT 'open',
    work_hours_text VARCHAR(100) DEFAULT 'متاح يومياً من 02:00 PM حتى 04:00 AM',
    commission_rate DECIMAL(5,2) DEFAULT 2.00,
    min_amount DECIMAL(10,2) DEFAULT 1000.00,
    max_amount DECIMAL(10,2) DEFAULT 60000.00,
    whatsapp_number VARCHAR(20) DEFAULT '201000000000'
);

INSERT INTO settings (id) VALUES (1);

CREATE TABLE wallets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    provider ENUM('vodafone', 'etisalat', 'orange', 'instapay') NOT NULL,
    wallet_number VARCHAR(50) NOT NULL,
    daily_limit DECIMAL(10,2) DEFAULT 60000.00,
    current_used DECIMAL(10,2) DEFAULT 0.00,
    is_active TINYINT(1) DEFAULT 1
);

INSERT INTO wallets (provider, wallet_number) VALUES
('vodafone', '01012345678'),
('etisalat', '01112345678'),
('orange', '01212345678');

CREATE TABLE orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_code VARCHAR(20) UNIQUE NOT NULL,
    send_method VARCHAR(30) NOT NULL,
    receive_method VARCHAR(30) DEFAULT 'instapay',
    send_amount DECIMAL(10,2) NOT NULL,
    receive_amount DECIMAL(10,2) NOT NULL,
    sender_phone VARCHAR(20) NOT NULL,
    receiver_ipa VARCHAR(100) NOT NULL,
    assigned_wallet VARCHAR(50) NOT NULL,
    status ENUM('pending', 'processing', 'completed', 'rejected') DEFAULT 'pending',
    admin_note VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
