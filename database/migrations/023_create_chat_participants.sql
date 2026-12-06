-- Additive integration migration from Ball ca8bde9.
-- MariaDB 10.11 compatible; users.id references Kin BIGINT UNSIGNED.
CREATE TABLE chat_participants (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id INT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role ENUM('member', 'admin') NOT NULL DEFAULT 'member',
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_read_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_chat_participants_room_user (room_id, user_id),
  INDEX idx_chat_participants_user_id (user_id),
  CONSTRAINT fk_chat_participants_room
    FOREIGN KEY (room_id) REFERENCES chat_rooms(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT fk_chat_participants_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
