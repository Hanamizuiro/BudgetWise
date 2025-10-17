# BudgetWise 💰

A React Native app that helps you discover and manage dining spots within your budget, featuring advanced navigation, reviews, and community features.

## ✨ Features

- 🗺️ **Interactive Map** - Discover restaurants with Mapbox integration
- 🧭 **3D Navigation** - Google Maps-like turn-by-turn directions
- 🌓 **Dark Mode** - Complete theme system with light/dark support
- ⭐ **Reviews & Ratings** - Write and manage restaurant reviews
- 💖 **Favorites** - Save and organize your favorite spots
- 👤 **User Profiles** - Manage your profile and budget preferences
- 🔐 **Authentication** - Secure login with Supabase
- 📱 **Cross-Platform** - Works on iOS and Android

## 🚀 Quick Start

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Set up environment variables**

   Create a `.env` file in the root directory:

   ```bash
   EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=your_mapbox_token
   ```

3. **Start the development server**

   ```bash
   npx expo start
   ```

4. **Run on device**

   - Press `i` for iOS simulator
   - Press `a` for Android emulator
   - Scan QR code with Expo Go app

## 📁 Project Structure

```
app/                    # Expo Router screens
├── (auth)/            # Authentication screens
├── (tabs)/            # Main tab navigation
components/            # React components
├── common/            # Shared components
├── features/          # Feature-specific components
│   ├── map/          # Map & navigation
│   ├── restaurant/   # Restaurant details
│   └── reviews/      # Review management
└── ui/               # Reusable UI components
contexts/              # React Context providers
services/              # API and business logic
constants/             # Theme and configuration
docs/                  # Documentation
```

## 🛠️ Tech Stack

- **Framework**: React Native + Expo SDK 54
- **Router**: Expo Router (file-based routing)
- **Database**: Supabase (PostgreSQL + Auth)
- **Maps**: Mapbox (@rnmapbox/maps)
- **State**: React Context API
- **Styling**: StyleSheet with custom theming
- **TypeScript**: Full type safety

## 📖 Documentation

- [Technical Documentation](./docs/TECHNICAL_DOCUMENTATION.md) - Complete technical guide
- [Component Structure](./components/README.md) - Component organization
- [Database Schemas](./docs/PROFILE_SCHEMA.md) - Supabase table schemas
- [Quick Start Guide](./docs/QUICK_START_AUTH.md) - Authentication setup

## 🏗️ Building for Production

### Using EAS Build

```bash
# Install EAS CLI
npm install -g eas-cli

# Build Android APK
eas build -p android --profile preview

# Build for production
eas build -p android --profile production
```

### Using Expo Dashboard

1. Visit https://expo.dev
2. Navigate to your project
3. Click "Builds" → "Create build"
4. Select platform and profile

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License.

## 🙏 Acknowledgments

- [Expo](https://expo.dev) - React Native framework
- [Mapbox](https://www.mapbox.com) - Map and navigation
- [Supabase](https://supabase.com) - Backend and authentication
- [React Navigation](https://reactnavigation.org) - Navigation library
