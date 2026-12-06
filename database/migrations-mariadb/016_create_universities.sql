-- Additive integration migration from Ball ca8bde9.
-- MariaDB 10.11 compatible; users.id references Kin BIGINT UNSIGNED.
CREATE TABLE universities (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name_th VARCHAR(200) NOT NULL,
  name_en VARCHAR(200) DEFAULT NULL,
  short_name VARCHAR(50) DEFAULT NULL,
  type ENUM('public', 'autonomous', 'private', 'rajabhat', 'rajamangala') NOT NULL DEFAULT 'public',
  province VARCHAR(100) NOT NULL,
  region VARCHAR(50) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  logo_url VARCHAR(500) DEFAULT NULL,
  cover_url VARCHAR(500) DEFAULT NULL,
  website_url VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_universities_type (type),
  INDEX idx_universities_province (province),
  INDEX idx_universities_name_th (name_th)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
