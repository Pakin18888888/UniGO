'use strict';

const { pool } = require('../config/database');

async function hasProfileCoverColumn() {
    const [rows] = await pool.execute(
        `SELECT 1 AS present FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'profiles' AND COLUMN_NAME = 'cover_url' LIMIT 1`
    );
    return rows.length > 0;
}

async function getMyProfile(userId) {
    const coverSupported = await hasProfileCoverColumn();
    const [rows] = await pool.execute(
        `SELECT
        CAST(u.id AS CHAR) AS userId,
        u.username,
        p.first_name AS firstName,
        p.last_name AS lastName,
        p.display_name AS displayName,
        p.avatar_url AS avatarUrl,
        ${coverSupported ? 'p.cover_url' : 'NULL'} AS coverUrl,
        ${coverSupported ? '1' : '0'} AS coverSupported,
        p.bio,
        p.status_text AS statusText,
        p.education_type AS educationType,
        p.age,
        p.school_name AS schoolName,
        p.grade_level AS gradeLevel,
        p.university_name AS universityName,
        p.university_year AS universityYear,
        p.contact_visibility AS contactVisibility,
        DATE_FORMAT(
            p.onboarding_completed_at,
            '%Y-%m-%dT%H:%i:%sZ'
        ) AS onboardingCompletedAt
    FROM users AS u
    INNER JOIN profiles AS p
        ON p.user_id = u.id
    WHERE u.id = ?
        AND u.is_active = 1
    LIMIT 1`,
        [String(userId)]
    );

    return rows[0] || null;
}

const PROFILE_COLUMNS = {
    firstName: 'first_name',
    lastName: 'last_name',
    displayName: 'display_name',
    bio: 'bio',
    statusText: 'status_text',
    contactVisibility: 'contact_visibility'
};

async function updateMyProfile(userId, data) {
    const assignments = [];
    const values = [];

    for (const [key, value] of Object.entries(data)) {
        if (
            !Object.prototype.hasOwnProperty.call(
                PROFILE_COLUMNS,
                key
            )
        ) {
            throw new Error('Invalid profile field.');
        }

        assignments.push(`${PROFILE_COLUMNS[key]} = ?`);
        values.push(value);
    }

    if (assignments.length === 0) {
        throw new Error('No fields to update.');
    }

    values.push(String(userId));

    await pool.execute(
        `UPDATE profiles
        SET ${assignments.join(', ')}
        WHERE user_id = ?`,
        values
    );

    return getMyProfile(userId);
}

async function getPublicProfile(userId) {
    const coverSupported = await hasProfileCoverColumn();
    const [rows] = await pool.execute(
        `SELECT
        CAST(u.id AS CHAR) AS userId,
        u.username,
        p.display_name AS displayName,
        p.avatar_url AS avatarUrl,
        ${coverSupported ? 'p.cover_url' : 'NULL'} AS coverUrl,
        p.bio,
        p.status_text AS statusText,
        p.education_type AS educationType
    FROM users AS u
    INNER JOIN profiles AS p
        ON p.user_id = u.id
    WHERE u.id = ?
        AND u.is_active = 1
    LIMIT 1`,
        [String(userId)]
    );

    return rows[0] || null;
}

async function completeOnboarding(userId, data) {
    await pool.execute(
        `UPDATE profiles
    SET
        education_type = ?,
        age = ?,
        school_name = ?,
        grade_level = ?,
        university_name = ?,
        university_year = ?,
        onboarding_completed_at = COALESCE(
            onboarding_completed_at,
            UTC_TIMESTAMP()
        )
    WHERE user_id = ?`,
        [
            data.educationType,
            data.age,
            data.schoolName,
            data.gradeLevel,
            data.universityName,
            data.universityYear,
            String(userId)
        ]
    );

    return getMyProfile(userId);
}

module.exports = {
    getMyProfile,
    updateMyProfile,
    getPublicProfile,
    completeOnboarding
};
