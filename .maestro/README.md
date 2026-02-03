# Maestro E2E Tests

End-to-end tests for BudgetWise using [Maestro](https://maestro.mobile.dev/).

## Prerequisites

1. Install Maestro CLI:
   ```bash
   # macOS
   curl -Ls "https://get.maestro.mobile.dev" | bash
   
   # Windows (using PowerShell)
   iwr -useb https://get.maestro.mobile.dev/windows | iex
   ```

2. Start an emulator/simulator or connect a physical device

3. Build and install the app:
   ```bash
   # Android
   npx expo run:android
   
   # iOS
   npx expo run:ios
   ```

## Running Tests

```bash
# Run all tests
maestro test .maestro/

# Run a specific flow
maestro test .maestro/auth/login.yaml

# Run with video recording
maestro test --video .maestro/

# Run in continuous mode (re-runs on file changes)
maestro test --continuous .maestro/
```

## Test Structure

```
.maestro/
├── auth/              # Authentication flows
│   ├── login.yaml
│   ├── register.yaml
│   └── forgot-password.yaml
├── onboarding/        # Onboarding flows
│   └── complete-onboarding.yaml
├── restaurant/        # Restaurant features
│   ├── search.yaml
│   ├── view-details.yaml
│   └── add-review.yaml
├── favorites/         # Favorites management
│   └── toggle-favorite.yaml
└── config.yaml        # Shared configuration
```

## Writing Tests

See [Maestro documentation](https://maestro.mobile.dev/reference/commands) for full command reference.

### Tips

1. Use `testID` props in React Native components for reliable element targeting
2. Use `waitForAnimationEnd` after navigation/transitions
3. Use conditional logic with `runFlow` for reusable sub-flows
4. Take screenshots at key points for debugging

## CI/CD Integration

For GitHub Actions, add to your workflow:

```yaml
- name: Run E2E Tests
  uses: mobile-dev-inc/action-maestro-cloud@v1
  with:
    api-key: ${{ secrets.MAESTRO_CLOUD_API_KEY }}
    app-file: app-release.apk
```
