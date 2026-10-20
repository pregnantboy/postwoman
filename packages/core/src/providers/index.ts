// Public interface of the providers module. Other modules import only this file (lint rule postwoman/module-boundaries).

export { acquireSesToken, buildEmail, createSesMailer, encodeDisplayName, type Mail, type Mailer } from './mail.js';
export { createUploadSource, createUploads, type UploadSource, type Uploads } from './uploads.js';
