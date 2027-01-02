const ImageKit = require('imagekit');
const { randomUUID } = require("node:crypto");



const imagekit = process.env.IMAGEKIT_PUBLIC_KEY && process.env.IMAGEKIT_PRIVATE_KEY && process.env.IMAGEKIT_URL_ENDPOINT && new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
});

async function uploadImage({ buffer, folder = '/products' }) {
    const ext = imageExtension(buffer);
    if (!ext) throw new Error('Unsupported image format');
    if (!imagekit) throw new Error('Missing ImageKit configuration');
    const res = await imagekit.upload({
        file: buffer,
        fileName: randomUUID() + "." + ext,
        folder,
    });
    return {
        url: res.url,
        thumbnail: res.thumbnailUrl || res.url,
        id: res.fileId,
    };
}

function imageExtension(buffer) {
    const header = buffer.subarray(0, 8).toString('hex');
    if (header === '89504e470d0a1a0a') return 'png';
    if (header.startsWith('ffd8ff')) return 'jpg';
    if (header.startsWith('52494646') && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
}
module.exports = { imagekit, uploadImage, imageExtension };
