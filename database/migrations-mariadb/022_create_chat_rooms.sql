-- Additive integration migration from Ball ca8bde9.
-- MariaDB 10.11 compatible; users.id references Kin BIGINT UNSIGNED.
CREATE TABLE chat_rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_type ENUM('direct', 'group') NOT NULL DEFAULT 'direct',
  name VARCHAR(150) DEFAULT NULL COMMENT 'ชื่อห้อง (ห้อง direct เป็น NULL ได้)',
  direct_key VARCHAR(64) DEFAULT NULL COMMENT 'คีย์กันห้อง 1-ต่อ-1 ซ้ำ รูปแบบ minId:maxId เช่น 1:2',
  created_by BIGINT UNSIGNED DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_chat_rooms_direct_key (direct_key),
  INDEX idx_chat_rooms_updated_at (updated_at),
  CONSTRAINT fk_chat_rooms_created_by
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
