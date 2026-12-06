-- Additive integration migration from Ball ca8bde9.
-- MariaDB 10.11 compatible; users.id references Kin BIGINT UNSIGNED.
CREATE TABLE faculties (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  university_id INT UNSIGNED NOT NULL,
  name_th VARCHAR(200) NOT NULL,
  name_en VARCHAR(200) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_faculties_university_id (university_id),
  CONSTRAINT fk_faculties_university
    FOREIGN KEY (university_id) REFERENCES universities(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
