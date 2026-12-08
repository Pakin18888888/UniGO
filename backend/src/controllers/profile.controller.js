// สารบัญฟังก์ชันในไฟล์นี้
// อ่านข้อมูลและเรียก API
//   getMe, getPublic
// บันทึกและเปลี่ยนข้อมูล
//   updateMe, uploadMyAvatar, deleteMyAvatar, uploadMyCover
//   deleteMyCover
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   onboarding

// รับคำขอและส่งผลตอบกลับของโปรไฟล์
'use strict';

const {
    getMyProfile,
    updateMyProfile,
    getPublicProfile,
    completeOnboarding
} = require('../services/profile.service');

const {
    validateProfileUpdate,
    validateUserId,
    validateOnboarding
} = require('../validators/profile.validator');

const {
    saveAvatar,
    deleteAvatar
} = require('../services/avatar.service');
const { saveCover, deleteCover } = require('../services/profile-cover.service');

// อ่านข้อมูลโปรไฟล์ของบัญชีปัจจุบัน
async function getMe(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เก็บ ค่า req.authUser.id ไว้ใน userId
        const userId = req.authUser.id;

        // รอเรียก getMyProfile() โดยส่ง userId และรอให้เสร็จ แล้วเก็บผลไว้ใน profile
        const profile = await getMyProfile(userId);

        // ถ้า profile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!profile) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Profile not found.'
            });
        }

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Profile retrieved successfully.',
            data: {
                profile
            }
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Get profile failed:”, error.code || error.message
        console.error(
            'Get profile failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// บันทึกข้อมูลโปรไฟล์ของบัญชีปัจจุบัน
async function updateMe(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateProfileUpdate() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateProfileUpdate(req.body);

    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validation.valid) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เก็บ ค่า req.authUser.id ไว้ใน userId
        const userId = req.authUser.id;

        // รอเรียก updateMyProfile() โดยส่ง userId, validation.data และรอให้เสร็จ แล้วเก็บผลไว้ใน profile
        const profile = await updateMyProfile(
            userId,
            validation.data
        );

        // ถ้า profile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!profile) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Profile not found.'
            });
        }

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Profile updated successfully.',
            data: {
                profile
            }
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Update profile failed:”, error.code || error.message
        console.error(
            'Update profile failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// โหลดพอร์ตสาธารณะของเจ้าของที่ระบุ
async function getPublic(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params ไว้ใน { userId }
    const { userId } = req.params;

    // ถ้า validateUserId(userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validateUserId(userId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก getPublicProfile() โดยส่ง userId และรอให้เสร็จ แล้วเก็บผลไว้ใน profile
        const profile = await getPublicProfile(userId);

        // ถ้า profile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!profile) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Profile not found or unavailable.'
            });
        }

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Public profile retrieved successfully.',
            data: {
                profile
            }
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Get public profile failed:”, error.code || error.message
        console.error(
            'Get public profile failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// ตรวจและบันทึกข้อมูลสำหรับเริ่มใช้งานบัญชี
async function onboarding(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateOnboarding() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateOnboarding(req.body);

    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validation.valid) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เก็บ ค่า req.authUser.id ไว้ใน userId
        const userId = req.authUser.id;

        // รอเรียก completeOnboarding() โดยส่ง userId, validation.data และรอให้เสร็จ แล้วเก็บผลไว้ใน profile
        const profile = await completeOnboarding(
            userId,
            validation.data
        );

        // ถ้า profile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!profile) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Profile not found.'
            });
        }

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Onboarding completed successfully.',
            data: {
                profile: {
                    userId: profile.userId,
                    educationType: profile.educationType,
                    age: profile.age,
                    schoolName: profile.schoolName,
                    gradeLevel: profile.gradeLevel,
                    universityName: profile.universityName,
                    universityYear: profile.universityYear,
                    onboardingCompletedAt:
                        profile.onboardingCompletedAt
                }
            }
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Onboarding failed:”, error.code || error.message
        console.error(
            'Onboarding failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// รับไฟล์เพื่อเปลี่ยนรูปโปรไฟล์ของเรา
async function uploadMyAvatar(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก saveAvatar() โดยส่ง req.authUser.id, req.file.buffer และรอให้เสร็จ แล้วเก็บผลไว้ใน avatarUrl
        const avatarUrl = await saveAvatar(
            req.authUser.id,
            req.file.buffer
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Avatar uploaded successfully.',
            data: {
                avatarUrl
            }
        });

    } catch (error) {
        // ถ้า [404, 415, 422].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if ([404, 415, 422].includes(error.status)) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง “Avatar upload failed:”, error.code || error.message
        console.error(
            'Avatar upload failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// ลบรูปโปรไฟล์ของบัญชีปัจจุบัน
async function deleteMyAvatar(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก deleteAvatar() โดยส่ง req.authUser.id และรอให้เสร็จ แล้วเก็บผลไว้ใน avatarUrl
        const avatarUrl = await deleteAvatar(
            req.authUser.id
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Avatar removed successfully.',
            data: {
                avatarUrl
            }
        });

    } catch (error) {
        // ถ้า error.status เท่ากับ 404 ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.status === 404) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง “Delete avatar failed:”, error.code || error.message
        console.error(
            'Delete avatar failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// รับไฟล์เพื่อเปลี่ยนรูปปกโปรไฟล์ของเรา
async function uploadMyCover(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก saveCover() โดยส่ง req.authUser.id, req.file.buffer และรอให้เสร็จ แล้วเก็บผลไว้ใน coverUrl
        const coverUrl = await saveCover(req.authUser.id, req.file.buffer);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({ success: true, message: 'Profile cover uploaded successfully.', data: { coverUrl } });
    } catch (error) {
        // ถ้า [404, 415, 422, 503].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if ([404, 415, 422, 503].includes(error.status)) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({ success: false, message: error.message });
        }
        // เรียก console.error() โดยส่ง “Profile cover upload failed:”, error.code || error.message
        console.error('Profile cover upload failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

// ลบรูปปกโปรไฟล์ของบัญชีปัจจุบัน
async function deleteMyCover(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก deleteCover() โดยส่ง req.authUser.id และรอให้เสร็จ แล้วเก็บผลไว้ใน coverUrl
        const coverUrl = await deleteCover(req.authUser.id);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({ success: true, message: 'Profile cover removed successfully.', data: { coverUrl } });
    } catch (error) {
        // ถ้า [404, 503].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if ([404, 503].includes(error.status)) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({ success: false, message: error.message });
        }
        // เรียก console.error() โดยส่ง “Profile cover removal failed:”, error.code || error.message
        console.error('Profile cover removal failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = {
    getMe,
    updateMe,
    getPublic,
    onboarding,
    uploadMyAvatar,
    deleteMyAvatar,
    uploadMyCover,
    deleteMyCover
};
