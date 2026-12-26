// Public API of the account slice. Other code imports only from here.
export { getAvatarKey, getExportEmails } from "./service"
export { findMascot, mascots, type Mascot } from "./lib/mascots"
export { DeleteAccountButton } from "./components/delete-account-button"
export { ExportEmailsSwitch } from "./components/export-emails-switch"
export { MascotPicker } from "./components/mascot-picker"
export { ProfilePhotoField } from "./components/profile-photo-field"
