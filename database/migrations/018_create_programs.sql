-- Additive integration migration from Ball ca8bde9.
-- MariaDB 10.11 compatible; users.id references Kin BIGINT UNSIGNED.
CREATE TABLE programs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  faculty_id INT UNSIGNED NOT NULL,
  name_th VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) DEFAULT NULL,
  degree_level ENUM('bachelor', 'master', 'doctoral') NOT NULL DEFAULT 'bachelor',
  study_type ENUM('regular', 'special', 'international') NOT NULL DEFAULT 'regular',
  tuition_fee INT UNSIGNED DEFAULT NULL COMMENT 'ค่าเทอมโดยประมาณต่อภาคเรียน (บาท)',
  duration_years TINYINT UNSIGNED NOT NULL DEFAULT 4,
  description TEXT DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_programs_faculty_id (faculty_id),
  CONSTRAINT fk_programs_faculty
    FOREIGN KEY (faculty_id) REFERENCES faculties(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
