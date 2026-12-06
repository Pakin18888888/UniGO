-- Additive integration migration from Ball ca8bde9.
-- MariaDB 10.11 compatible; users.id references Kin BIGINT UNSIGNED.
CREATE TABLE admission_details (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  program_id INT UNSIGNED NOT NULL,
  academic_year SMALLINT UNSIGNED NOT NULL COMMENT 'ปีการศึกษา พ.ศ. เช่น 2569',
  tcas_round TINYINT UNSIGNED NOT NULL COMMENT 'รอบ TCAS (1=Portfolio, 2=Quota, 3=Admission, 4=Direct)',
  round_name VARCHAR(100) NOT NULL,
  quota_seats INT UNSIGNED DEFAULT NULL,
  min_gpax DECIMAL(3, 2) DEFAULT NULL,
  required_exams VARCHAR(255) DEFAULT NULL,
  criteria_summary TEXT DEFAULT NULL,
  application_url VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_admission_program_year (program_id, academic_year),
  CONSTRAINT fk_admission_program
    FOREIGN KEY (program_id) REFERENCES programs(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
