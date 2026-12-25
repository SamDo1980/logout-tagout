// Picture address, set by scripts/set-image-host.mjs. Empty = pictures come from the project folder.
export const IMAGE_HOST = 'https://raw.githubusercontent.com/thanhtrucNG/lockout-tagout/main/';
export const imageURL = file => (IMAGE_HOST || './') + file;
