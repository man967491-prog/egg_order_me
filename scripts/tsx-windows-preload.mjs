import os from 'node:os';

// tsx uses os.userInfo().username only to name its temporary runtime directory.
// Some managed Windows Node environments fail this OS lookup despite having a
// valid USERNAME/USERPROFILE; supply those existing values as a fallback.
if (process.platform === 'win32') {
  try {
    os.userInfo();
  } catch {
    os.userInfo = () => ({
      uid: -1,
      gid: -1,
      username: process.env.USERNAME || 'eggtrack',
      shell: null,
      homedir: process.env.USERPROFILE || os.tmpdir(),
    });
  }
}
