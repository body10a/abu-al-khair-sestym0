Fixes applied in this build:
- Centralized account settings directly in Neon/Postgres with a dedicated Vercel API endpoint.
- Account changes update the shared_settings row and are visible to every device using the same deployment.
- Bootstrap admin/4321 remains valid only until a successful account change marks the row custom.
- Added direct settings and preferences API handlers using Vercel/Neon environment variables.
- Improved theme application at document + body level for reliable dark/light switching.
- Kept all existing device/customer shared-storage code intact.

Verification:
- Node syntax checks passed for changed server/API files.
- JSON parsing checks passed for package/config files.
- ZIP contents inspected after packaging.
- A real Vercel/Neon remote integration test was not possible without access to the user's deployed environment.
