'use strict';

const EDITABLE_FIELDS = {
    firstName: { max: 100, required: true },
    lastName: { max: 100, required: true },
    displayName: { max: 100, nullable: true },
    bio: { max: 500, nullable: true },
    statusText: { max: 100, nullable: true },
    contactVisibility: {
        values: ['private', 'followers', 'public']
    }
};

function validateProfileUpdate(body) {
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        return {
            valid: false,
            status: 400,
            message: 'Invalid request body.'
        };
    }

    const keys = Object.keys(body);

    if (keys.length === 0) {
        return {
            valid: false,
            status: 400,
            message: 'No fields to update.'
        };
    }

    const data = {};

    for (const key of keys) {
        if (
            !Object.prototype.hasOwnProperty.call(
                EDITABLE_FIELDS,
                key
            )
        ) {
            return {
                valid: false,
                status: 400,
                message: `Field '${key}' is not editable.`
            };
        }

        const rule = EDITABLE_FIELDS[key];
        const value = body[key];

        if (value === null && rule.nullable) {
            data[key] = null;
            continue;
        }

        if (typeof value !== 'string') {
            return {
                valid: false,
                status: 422,
                message: `${key} must be a string.`
            };
        }

        const text = value.trim();

        if (rule.required && !text) {
            return {
                valid: false,
                status: 422,
                message: `${key} cannot be empty.`
            };
        }

        if (rule.max && [...text].length > rule.max) {
            return {
                valid: false,
                status: 422,
                message: `${key} exceeds ${rule.max} characters.`
            };
        }

        if (rule.values && !rule.values.includes(text)) {
            return {
                valid: false,
                status: 422,
                message: `Invalid ${key}.`
            };
        }

        data[key] = text;
    }

    return {
        valid: true,
        data
    };
}

function validateUserId(userId) {
    if (
        typeof userId !== 'string' ||
        !/^[1-9][0-9]{0,19}$/.test(userId)
    ) {
        return false;
    }

    return BigInt(userId) <= 18446744073709551615n;
}

// Proposed development limits
const MIN_AGE = 7;
const MAX_AGE = 120;
const MAX_UNIVERSITY_YEAR = 10;

function validateOnboarding(body) {
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });

    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        return fail(400, 'Invalid request body.');
    }

    const allowedFields = [
        'educationType',
        'age',
        'schoolName',
        'gradeLevel',
        'universityName',
        'universityYear'
    ];

    for (const key of Object.keys(body)) {
        if (!allowedFields.includes(key)) {
            return fail(400, `Field '${key}' is not allowed.`);
        }
    }

    const { educationType, age } = body;

    const allowedTypes = ['school', 'university', 'general'];

    if (!allowedTypes.includes(educationType)) {
        return fail(422, 'Invalid educationType.');
    }

    if (
        age !== undefined && age !== null &&
        (!Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE)
    ) {
        return fail(422, 'กรุณากรอกอายุระหว่าง 7 ถึง 120 ปี');
    }

    const data = {
        educationType,
        age: age ?? null,
        schoolName: null,
        gradeLevel: null,
        universityName: null,
        universityYear: null
    };

    const has = key =>
        Object.prototype.hasOwnProperty.call(body, key);

    function validText(value, max) {
        return (
            typeof value === 'string' &&
            value.trim().length > 0 &&
            [...value.trim()].length <= max
        );
    }

    if (educationType === 'school') {
        if (has('universityName') || has('universityYear')) {
            return fail(
                422,
                'University fields are not allowed for school students.'
            );
        }

        if (!validText(body.schoolName, 200)) {
            return fail(422, 'Invalid schoolName.');
        }

        if (!validText(body.gradeLevel, 30)) {
            return fail(422, 'Invalid gradeLevel.');
        }

        data.schoolName = body.schoolName.trim();
        data.gradeLevel = body.gradeLevel.trim();
    }

    if (educationType === 'university') {
        if (has('schoolName') || has('gradeLevel')) {
            return fail(
                422,
                'School fields are not allowed for university students.'
            );
        }

        if (!validText(body.universityName, 200)) {
            return fail(422, 'Invalid universityName.');
        }

        if (
            !Number.isInteger(body.universityYear) ||
            body.universityYear < 1 ||
            body.universityYear > MAX_UNIVERSITY_YEAR
        ) {
            return fail(422, 'Invalid universityYear.');
        }

        data.universityName = body.universityName.trim();
        data.universityYear = body.universityYear;
    }

    if (educationType === 'general') {
        const educationFields = [
            'gradeLevel',
            'universityName',
            'universityYear'
        ];

        if (educationFields.some(has)) {
            return fail(
                422,
                'Education fields are not allowed for general users.'
            );
        }

        if (has('schoolName')) {
            if (body.schoolName !== null && !validText(body.schoolName, 200)) {
                return fail(422, 'Invalid schoolName.');
            }
            data.schoolName = typeof body.schoolName === 'string'
                ? body.schoolName.trim()
                : null;
        }
    }

    return {
        valid: true,
        data
    };
}

module.exports = {
    validateProfileUpdate,
    validateUserId,
    validateOnboarding
};
