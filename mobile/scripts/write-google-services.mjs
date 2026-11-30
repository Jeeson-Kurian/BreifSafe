// Writes mobile/google-services.json for CI builds.
//
// - With the GOOGLE_SERVICES_JSON secret (the file from the Firebase console),
//   the build talks to the real Firebase project.
// - Without it, a placeholder with the right package name is written, so the
//   native build can still be verified. Such an APK installs and runs, but
//   cloud explanations fail until a real file is used.
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const target = fileURLToPath(new URL('../google-services.json', import.meta.url));
const secret = process.env.GOOGLE_SERVICES_JSON?.trim();

if (secret) {
  JSON.parse(secret); // fail early on a broken secret
  writeFileSync(target, secret);
  console.log('google-services.json written from the GOOGLE_SERVICES_JSON secret.');
} else if (existsSync(target)) {
  console.log('google-services.json already present; leaving it unchanged.');
} else {
  const placeholder = {
    project_info: {
      project_number: '000000000000',
      project_id: 'briefsafe-ci-placeholder',
      storage_bucket: 'briefsafe-ci-placeholder.appspot.com',
    },
    client: [
      {
        client_info: {
          mobilesdk_app_id: '1:000000000000:android:0000000000000000000000',
          android_client_info: { package_name: 'ai.frischgeist.briefsafe' },
        },
        oauth_client: [],
        api_key: [{ current_key: 'AIzaSyPlaceholderPlaceholderPlaceholde' }],
        services: { appinvite_service: { other_platform_oauth_client: [] } },
      },
    ],
    configuration_version: '1',
  };
  writeFileSync(target, JSON.stringify(placeholder, null, 2));
  console.log('No GOOGLE_SERVICES_JSON secret: wrote a placeholder (cloud calls will fail in this build).');
}
