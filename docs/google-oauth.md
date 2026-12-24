# Create a Google OAuth client

[← Development guide](development.md)

The app needs a Google OAuth client so that people can sign in. Whoever builds the app does this **once**. People who install a release don't need it.

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. In **APIs & Services → Library**, find **Google Drive API** and click **Enable**.
3. In **Google Auth Platform**, enter an app name and email. For **Audience**, choose **External**.
4. In **Data Access**, add the scope `https://www.googleapis.com/auth/drive`.
5. In **Audience → Test users**, add the Google accounts you will test with.
6. In **Clients**, create a client of type **Desktop app** and download its JSON file.

While the project is in **Testing**, only test users can sign in, and they must sign in again after 7 days. For a wide release, Google has to review the app, because `drive` is a restricted scope.

## Use the client in a build

Do one of the following:

- Put the JSON file in the project root and keep its name, `client_secret_*.json`.
- Set the environment variables `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. These win if you do both.

`.gitignore` already excludes the JSON file. Never commit it or send it to anyone.

## Use the client in GitHub Actions

Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in **Settings → Secrets and variables → Actions → Repository secrets**.
