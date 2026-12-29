# Cadology Frontend Roadmap

## Previous Features (Archived)

This document outlines the major features that were implemented in the previous Angular-based frontend before the migration to Taiga UI.

### Training Management

- **Training Details Page**: Display individual training sessions with comprehensive metrics including lap times, distances, and performance analysis
- **Training List/Dashboard**: Browse and filter all recorded trainings with quick-view statistics
- **Lap Analysis**: Detailed lap-by-lap breakdown with time measurements and speed calculations

### Performance Analytics

- **Performance Progress Tracking**: Monitor skating performance over time with visual indicators
- **Activity Statistics**: Calculate and display aggregated metrics:
  - Total laps and distance covered
  - Fastest lap times
  - Average speeds
  - Number of activities and training days
  - Longest individual sessions

### Leaderboards & Rankings

- **Weekly Standings**: Rank competitors by performance metrics for a given week
- **Location-Based Leaderboards**: Support for multiple skating locations (e.g., Haarlem)
- **Customizable Time Periods**: View standings for day, week, month, season, or custom date ranges

### Domain Logic & Calculations

- **Lap Series Analysis**: Complex calculations for lap time analysis and speed determination
- **Training Season Goals**: Track progress toward seasonal objectives
- **Statistical Analysis**: Calculate min/max/sum/average metrics across training data

### Visualizations

- **Chart Integration**: ngx-charts for performance visualization (line charts, bar charts)
- **Responsive Design**: Mobile-first layout supporting tablets and desktop displays
- **Custom Charts**: Angle gauge and histogram components for specialized metrics

### Profile & User Features

- **User Profiles**: Basic profile information and training history
- **Persistent Filtering**: Maintain list filter state when navigating between pages
- **Transponder Selection**: Choose which transponder/athlete data to view

---

## Current Implementation (Taiga UI Foundation)

### Tech Stack

- **Framework**: Angular 22 with standalone components
- **UI Framework**: Taiga UI 5.39.0 with ice-blue theme
- **Charts**: Taiga Charts addon (ready for future use)
- **Build**: Angular CLI with esbuild
- **Testing**: Vitest + jsdom
- **Linting**: ESLint + Prettier

### Current Features

- **Dashboard**: Welcome page with navigation to leaderboard
- **Weekly Leaderboard**: Haarlem standings for the current week using existing API
- **Responsive Design**: Mobile and desktop optimized layouts
- **Error Handling**: Graceful error messages for failed API calls
- **Loading States**: Visual feedback during data loading

### Architecture

- **Pages**: Dashboard, Leaderboard
- **Services**: Leaderboard data service connecting to backend API
- **Components**: Standalone, composable, with minimal styling
- **Styling**: CSS custom properties with ice-blue theme variables
- **Path Aliases**: Configured for `@pages`, `@services`, `@features`, `@environment`

---

## Future Roadmap

### Phase 2: Restore Analytics

- [ ] Extract and restore performance statistics display
- [ ] Implement lap analysis component
- [ ] Build training progress tracker
- [ ] Add time-period selector for custom ranges

### Phase 3: Advanced Leaderboards

- [ ] Multi-location leaderboard support
- [ ] Custom date range selection
- [ ] Season-based standings
- [ ] Export leaderboard data

### Phase 4: Training Details

- [ ] Individual training session page
- [ ] Lap-by-lap breakdown table
- [ ] Performance graphs with Taiga Charts
- [ ] Speed analysis and comparisons

### Phase 5: User Features

- [ ] Profile page with personal statistics
- [ ] Transponder/athlete selector
- [ ] Persistent user preferences
- [ ] Training history timeline

### Phase 6: Advanced Visualizations

- [ ] Line charts for progress over time
- [ ] Comparative analytics between athletes
- [ ] Customizable metrics dashboard
- [ ] Export functionality

---

## Development Guidelines

### Coding Standards

- Use Angular 22 standalone components
- Inject dependencies using `inject()` function
- Use TypeScript strict mode
- Follow ESLint and Prettier rules

### Component Structure

- **Selectors**: Use `cad-` prefix
- **Styling**: Component-scoped styles, CSS custom properties for theming
- **Templates**: Use `*ngIf` and `*ngFor` (control-flow rule disabled for compatibility)
- **Services**: Provide at root level, use inject()

### Design System

- **Theme**: Ice blue (`#0ea5e9`) with supporting neutrals
- **Spacing**: Use rem units based on 1rem = 16px
- **Responsive**: Mobile-first with breakpoint at 768px
- **Components**: Prefer Taiga UI components over custom HTML when possible

### Testing

- Unit tests for services and components
- Use Vitest for speed and compatibility
- Mock HTTP calls in tests
- Run: `npm test -- --watch=false`

### Building & Deployment

- Build: `npm run build`
- Lint: `npm run lint`
- Format: `npx prettier --write .`
- Dev server: `npm run start:dev`

---

## Notes for Future Contributors

1. The backend API (`environment.apiUrl`) already supports standings queries with location, period, and date filters
2. The domain logic for training calculations exists in `src/app/domain/training/` and should be restored gradually
3. All previous components have been archived - refer to git history (branch `main`) for implementation details
4. Taiga UI provides comprehensive documentation at https://taiga-ui.io
5. Angular 22+ uses control flow syntax (`@if`, `@for`) but we use `*ngIf` and `*ngFor` for broader compatibility
