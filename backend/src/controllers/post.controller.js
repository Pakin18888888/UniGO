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

async function create(req, res) {
    const files = req.files || [];

    const validation = validateCreatePost(
        req.body,
        files
    );

    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const post = await createPost(
            req.authUser.id,
            validation.data,
            files
        );

        return res.status(201).json({
            success: true,
            message: 'Post created successfully.',
            data: {
                post
            }
        });

    } catch (error) {
        if (
            [400, 401, 413, 415, 422]
                .includes(error.status)
        ) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            'Create post failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function servePostImage(req, res, next) {
    try {
        const filePath =
            await findVisiblePostImage(
                req.params.filename
            );

        if (!filePath) {
            return res.status(404).json({
                success: false,
                message: 'Image not found.'
            });
        }

        res.setHeader(
            'X-Content-Type-Options',
            'nosniff'
        );

        res.setHeader(
            'Cache-Control',
            'no-store'
        );

        return res.sendFile(
            filePath,
            {
                cacheControl: false,
                lastModified: false
            },
            (error) => {
                if (!error) return;

                if (res.headersSent) {
                    return next(error);
                }

                if (
                    error.code === 'ENOENT' ||
                    error.status === 404
                ) {
                    return res.status(404).json({
                        success: false,
                        message: 'Image not found.'
                    });
                }

                return res.status(500).json({
                    success: false,
                    message: 'Internal server error.'
                });
            }
        );

    } catch (error) {
        console.error(
            'Serve post image failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function getDetail(req, res) {
    const postId = req.params.postId;

    if (!validatePostId(postId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    try {
        const viewerId =
            req.authUser?.id ?? null;

        const post = await getPostDetail(
            postId,
            viewerId
        );

        if (!post) {
            return res.status(404).json({
                success: false,
                message: 'Post not found or unavailable.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Post retrieved successfully.',
            data: {
                post
            }
        });

    } catch (error) {
        console.error(
            'Get post detail failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function getList(req, res) {
    const validation = validateFeedQuery(
        req.query
    );

    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const viewerId =
            req.authUser?.id ?? null;

        const data = await getFeed(
            validation.data,
            viewerId
        );

        return res.status(200).json({
            success: true,
            message: 'Posts retrieved successfully.',
            data
        });

    } catch (error) {
        console.error(
            'Get feed failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function update(req, res) {
    const postId = req.params.postId;

    if (!validatePostId(postId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    if (!req.is('application/json')) {
        return res.status(400).json({
            success: false,
            message: 'Use application/json.'
        });
    }

    const validation = validateUpdatePost(
        req.body
    );

    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const post = await updatePost(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            validation.data
        );

        return res.status(200).json({
            success: true,
            message: 'Post updated successfully.',
            data: {
                post
            }
        });

    } catch (error) {
        if (
            [400, 401, 403, 404, 409, 422]
                .includes(error.status)
        ) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            'Update post failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function remove(req, res) {
    const postId = req.params.postId;

    if (!validatePostId(postId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    try {
        await deletePost(
            req.authUser.id,
            req.session.sessionVersion,
            postId
        );

        return res.status(200).json({
            success: true,
            message: 'Post deleted successfully.',
            data: null
        });

    } catch (error) {
        if (
            [400, 401, 403, 404]
                .includes(error.status)
        ) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            'Delete post failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function addMedia(req, res) {
    const postId = req.params.postId;

    if (!validatePostId(postId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    try {
        const media = await addPostMedia(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            req.file
        );

        return res.status(201).json({
            success: true,
            message:
                'Post image uploaded successfully.',

            data: {
                media
            }
        });

    } catch (error) {
        if (
            [400, 401, 403, 404, 409, 413, 415, 422]
                .includes(error.status)
        ) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            'Add post media failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function removeMedia(req, res) {
    const {
        postId,
        mediaId
    } = req.params;

    if (
        !validatePostId(postId) ||
        !validatePostId(mediaId)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId or mediaId.'
        });
    }

    try {
        await deletePostMedia(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            mediaId
        );

        return res.status(200).json({
            success: true,
            message:
                'Post image deleted successfully.',

            data: null
        });

    } catch (error) {
        if (
            [400, 401, 403, 404, 409]
                .includes(error.status)
        ) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            'Delete post media failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function changeLike(req, res, isLiked) {
    const postId = req.params.postId;

    if (!validatePostId(postId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    try {
        const likeCount = await setPostLike(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            isLiked
        );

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
        if ([401, 404].includes(error.status)) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            isLiked ? 'Like post failed:' : 'Unlike post failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

function like(req, res) {
    return changeLike(req, res, true);
}

function unlike(req, res) {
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
