// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   create, update, remove, addMedia
//   removeMedia, changeLike
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   servePostImage, like, unlike
// อ่านข้อมูลและเรียก API
//   getDetail, getList

// รับคำขอและส่งผลตอบกลับของโพสต์
'use strict';

const {
    createPost,
    findVisiblePostImage,
    getPostDetail,
    getFeed,
    updatePost,
    deletePost,
    addPostMedia,
    deletePostMedia,
    setPostLike
} = require('../services/post.service');

const {
    validateCreatePost,
    validatePostId,
    validateFeedQuery,
    validateUpdatePost
} = require('../validators/post.validator');

// รับข้อมูลเพื่อสร้างรายการใหม่
async function create(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.files ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล ไว้ใน files
    const files = req.files || [];

    // เรียก validateCreatePost() โดยส่ง req.body, files แล้วเก็บผลไว้ใน validation
    const validation = validateCreatePost(
        req.body,
        files
    );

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
        // รอเรียก createPost() โดยส่ง req.authUser.id, validation.data, files และรอให้เสร็จ แล้วเก็บผลไว้ใน post
        const post = await createPost(
            req.authUser.id,
            validation.data,
            files
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(201).json({
            success: true,
            message: 'Post created successfully.',
            data: {
                post
            }
        });

    } catch (error) {
        // ถ้า [400, 401, 413, 415, 422] .includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            [400, 401, 413, 415, 422]
                .includes(error.status)
        ) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง “Create post failed:”, error.code || error.message
        console.error(
            'Create post failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// ตรวจสิทธิ์แล้วส่งไฟล์รูปของโพสต์
async function servePostImage(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก findVisiblePostImage() โดยส่ง req.params.filename และรอให้เสร็จ แล้วเก็บผลไว้ใน filePath
        const filePath =
            await findVisiblePostImage(
                req.params.filename
            );

        // ถ้า filePath เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!filePath) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Image not found.'
            });
        }

        // เรียก res.setHeader() โดยส่ง “X-Content-Type-Options”, “nosniff”
        res.setHeader(
            'X-Content-Type-Options',
            'nosniff'
        );

        // เรียก res.setHeader() โดยส่ง “Cache-Control”, “no-store”
        res.setHeader(
            'Cache-Control',
            'no-store'
        );

        // ส่ง เรียก res.sendFile() โดยส่ง filePath, { cacheControl: false, lastModified: false }, (error) => { if (!error) return; if (res.headersSent) { return next(error); } if ( error.code = กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.sendFile(
            filePath,
            {
                cacheControl: false,
                lastModified: false
            },
            (error) => {
                // ถ้า error เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
                if (!error) return;

                // ถ้า res.headersSent เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                if (res.headersSent) {
                    // ส่ง เรียก next() โดยส่ง error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                    return next(error);
                }

                // ถ้า error.code เท่ากับ “ENOENT” หรือ error.status เท่ากับ 404 ให้ทำคำสั่งในเงื่อนไขนี้
                if (
                    error.code === 'ENOENT' ||
                    error.status === 404
                ) {
                    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                    return res.status(404).json({
                        success: false,
                        message: 'Image not found.'
                    });
                }

                // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return res.status(500).json({
                    success: false,
                    message: 'Internal server error.'
                });
            }
        );

    } catch (error) {
        // เรียก console.error() โดยส่ง “Serve post image failed:”, error.code || error.message
        console.error(
            'Serve post image failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// อ่านรายละเอียดของรายการตามรหัส
async function getDetail(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.postId ไว้ใน postId
    const postId = req.params.postId;

    // ถ้า validatePostId(postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(postId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เก็บ req.authUser?.id ถ้ายังไม่มีจึงใช้ null ไว้ใน viewerId
        const viewerId =
            req.authUser?.id ?? null;

        // รอเรียก getPostDetail() โดยส่ง postId, viewerId และรอให้เสร็จ แล้วเก็บผลไว้ใน post
        const post = await getPostDetail(
            postId,
            viewerId
        );

        // ถ้า post เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!post) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Post not found or unavailable.'
            });
        }

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Post retrieved successfully.',
            data: {
                post
            }
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Get post detail failed:”, error.code || error.message
        console.error(
            'Get post detail failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// อ่านรายการตามตัวกรองของคำขอ
async function getList(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateFeedQuery() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validateFeedQuery(
        req.query
    );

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
        // เก็บ req.authUser?.id ถ้ายังไม่มีจึงใช้ null ไว้ใน viewerId
        const viewerId =
            req.authUser?.id ?? null;

        // รอเรียก getFeed() โดยส่ง validation.data, viewerId และรอให้เสร็จ แล้วเก็บผลไว้ใน data
        const data = await getFeed(
            validation.data,
            viewerId
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Posts retrieved successfully.',
            data
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Get feed failed:”, error.code || error.message
        console.error(
            'Get feed failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// รับข้อมูลเพื่อแก้ไขรายการเดิม
async function update(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.postId ไว้ใน postId
    const postId = req.params.postId;

    // ถ้า validatePostId(postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(postId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    // ถ้า req.is('application/json') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!req.is('application/json')) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Use application/json.'
        });
    }

    // เรียก validateUpdatePost() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateUpdatePost(
        req.body
    );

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
        // รอเรียก updatePost() โดยส่ง req.authUser.id, req.session.sessionVersion, postId และรอให้เสร็จ แล้วเก็บผลไว้ใน post
        const post = await updatePost(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            validation.data
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Post updated successfully.',
            data: {
                post
            }
        });

    } catch (error) {
        // ถ้า [400, 401, 403, 404, 409, 422] .includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            [400, 401, 403, 404, 409, 422]
                .includes(error.status)
        ) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง “Update post failed:”, error.code || error.message
        console.error(
            'Update post failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// นำรายการที่ระบุออกจากที่จัดเก็บ
async function remove(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.postId ไว้ใน postId
    const postId = req.params.postId;

    // ถ้า validatePostId(postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(postId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก deletePost() โดยส่ง req.authUser.id, req.session.sessionVersion, postId และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await deletePost(
            req.authUser.id,
            req.session.sessionVersion,
            postId
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Post deleted successfully.',
            data: null
        });

    } catch (error) {
        // ถ้า [400, 401, 403, 404] .includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            [400, 401, 403, 404]
                .includes(error.status)
        ) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง “Delete post failed:”, error.code || error.message
        console.error(
            'Delete post failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// เพิ่มไฟล์สื่อเข้าในโพสต์ที่ระบุ
async function addMedia(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.postId ไว้ใน postId
    const postId = req.params.postId;

    // ถ้า validatePostId(postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(postId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก addPostMedia() โดยส่ง req.authUser.id, req.session.sessionVersion, postId และรอให้เสร็จ แล้วเก็บผลไว้ใน media
        const media = await addPostMedia(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            req.file
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(201).json({
            success: true,
            message:
                'Post image uploaded successfully.',

            data: {
                media
            }
        });

    } catch (error) {
        // ถ้า [400, 401, 403, 404, 409, 413, 415, 422] .includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            [400, 401, 403, 404, 409, 413, 415, 422]
                .includes(error.status)
        ) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง “Add post media failed:”, error.code || error.message
        console.error(
            'Add post media failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// ลบไฟล์สื่อออกจากโพสต์ที่ระบุ
async function removeMedia(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params ไว้ใน { postId, mediaId }
    const {
        postId,
        mediaId
    } = req.params;

    // ถ้า validatePostId(postId) เป็นค่าว่างหรือ false หรือ validatePostId(mediaId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !validatePostId(postId) ||
        !validatePostId(mediaId)
    ) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid postId or mediaId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก deletePostMedia() โดยส่ง req.authUser.id, req.session.sessionVersion, postId และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await deletePostMedia(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            mediaId
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message:
                'Post image deleted successfully.',

            data: null
        });

    } catch (error) {
        // ถ้า [400, 401, 403, 404, 409] .includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            [400, 401, 403, 404, 409]
                .includes(error.status)
        ) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง “Delete post media failed:”, error.code || error.message
        console.error(
            'Delete post media failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// รับคำขอเปลี่ยนสถานะถูกใจโพสต์
async function changeLike(req, res, isLiked) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / isLiked

    // เก็บ ค่า req.params.postId ไว้ใน postId
    const postId = req.params.postId;

    // ถ้า validatePostId(postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(postId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก setPostLike() โดยส่ง req.authUser.id, req.session.sessionVersion, postId และรอให้เสร็จ แล้วเก็บผลไว้ใน likeCount
        const likeCount = await setPostLike(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            isLiked
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: isLiked
                ? 'Post liked successfully.'
                : 'Post unliked successfully.',
            data: {
                postId,
                isLikedByMe: isLiked,
                likeCount
            }
        });
    } catch (error) {
        // ถ้า [401, 404].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if ([401, 404].includes(error.status)) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        // เรียก console.error() โดยส่ง isLiked ? 'Like post failed:' : 'Unlike post failed:', error.code || error.message
        console.error(
            isLiked ? 'Like post failed:' : 'Unlike post failed:',
            error.code || error.message
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// บันทึกการถูกใจโพสต์ของผู้ใช้
function like(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก changeLike() เพื่อรับคำขอเปลี่ยนสถานะถูกใจโพสต์ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return changeLike(req, res, true);
}

// เอาการถูกใจโพสต์ของผู้ใช้ออก
function unlike(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก changeLike() เพื่อรับคำขอเปลี่ยนสถานะถูกใจโพสต์ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return changeLike(req, res, false);
}

module.exports = {
    create,
    servePostImage,
    getDetail,
    getList,
    update,
    remove,
    addMedia,
    removeMedia,
    like,
    unlike
};
