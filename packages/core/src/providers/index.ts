// Public interface of the providers module. Other modules import only this file (lint rule postwoman/module-boundaries).

export { acquireSesToken, buildEmail, createRealSes, createSesMailer, encodeDisplayName, type Mail, type Mailer } from './mail.js';
export {
  attachmentDisposition,
  createFileStore,
  createFileUploads,
  createUploadSource,
  createUploads,
  s3CredentialSource,
  SCAN_TAG_KEY,
  type FileStore,
  type FileUploads,
  type UploadSource,
  type Uploads,
} from './uploads.js';
