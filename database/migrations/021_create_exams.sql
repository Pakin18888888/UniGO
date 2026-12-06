-- Additive integration migration from Ball ca8bde9.
-- MariaDB 10.11 compatible; users.id references Kin BIGINT UNSIGNED.
CREATE TABLE exams (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  exam_year SMALLINT UNSIGNED DEFAULT NULL COMMENT 'ปี พ.ศ. ของข้อสอบ เช่น 2567',
  difficulty ENUM('easy', 'medium', 'hard') NOT NULL DEFAULT 'medium',
  duration_minutes SMALLINT UNSIGNED DEFAULT NULL,
  total_questions SMALLINT UNSIGNED DEFAULT NULL,
  summary TEXT DEFAULT NULL,
  file_url VARCHAR(500) DEFAULT NULL,
  answer_key_url VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_exams_category_id (category_id),
  INDEX idx_exams_year (exam_year),
  CONSTRAINT fk_exams_category
    FOREIGN KEY (category_id) REFERENCES exam_categories(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
