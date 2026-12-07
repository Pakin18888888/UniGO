ALTER TABLE faculties
  ADD UNIQUE KEY uq_faculties_university_id_id (university_id, id);

ALTER TABLE portfolios
  ADD COLUMN university_id INT UNSIGNED NULL,
  ADD COLUMN faculty_id INT UNSIGNED NULL,
  ADD COLUMN cover_image_key VARCHAR(500) NULL,
  ADD INDEX idx_portfolios_university_visibility_deleted (university_id, visibility, deleted_at),
  ADD CONSTRAINT fk_portfolios_university
    FOREIGN KEY (university_id) REFERENCES universities(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT fk_portfolios_faculty_university
    FOREIGN KEY (university_id, faculty_id) REFERENCES faculties(university_id, id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT chk_portfolio_faculty_requires_university
    CHECK (faculty_id IS NULL OR university_id IS NOT NULL);

ALTER TABLE profiles
  ADD COLUMN cover_url VARCHAR(500) NULL;
