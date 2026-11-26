# DineFlow Workflows

## 1. Customer QR Scanning

```mermaid
flowchart TD
    Start[Customer scans QR code] --> Open[Open public menu URL]
    Open --> Load[Load React /menu page]
    Load --> API[GET public restaurant and menu data]
    API --> Render[Render restaurant information and foods]
    Render --> End[Customer views menu]
```

## 2. Customer Menu Browsing

```mermaid
flowchart TD
    Start[/menu loads/] --> R[Get restaurant details]
    R --> C[Get categories]
    C --> F[Get available foods]
    F --> Search{Customer searches?}
    Search -->|Yes| FilterSearch[Filter by name or description]
    Search -->|No| Category
    FilterSearch --> Category{Customer selects category?}
    Category -->|Yes| FilterCategory[Filter selected category]
    Category -->|No| Display
    FilterCategory --> Display[Display food cards]
```

## 3. Admin Login

```mermaid
flowchart TD
    Start[Open /admin/login] --> Submit[Submit credentials]
    Submit --> API[POST /api/auth/login]
    API --> Valid{Credentials valid?}
    Valid -->|No| Error[Show authentication error]
    Valid -->|Yes| JWT[Receive JWT]
    JWT --> Store[Store authentication state]
    Store --> Dash[Redirect to dashboard]
    Error --> Submit
```

## 4. Food Creation

```mermaid
flowchart TD
    Start[Administrator opens food form] --> Fill[Enter name, category, price, description, status]
    Fill --> Image{Image selected?}
    Image -->|Yes| Upload[Validate and upload image]
    Upload --> Create
    Image -->|No| Create[POST food]
    Create --> Validate{Valid request?}
    Validate -->|No| Show[Show field errors]
    Validate -->|Yes| Save[Save food in MongoDB]
    Save --> List[Refresh food list]
```

## 5. Food Editing

```mermaid
flowchart TD
    Start[Select a food] --> Load[GET food details]
    Load --> Edit[Change fields]
    Edit --> Replace{Replace image?}
    Replace -->|Yes| Upload[Upload and store new image]
    Upload --> Update
    Replace -->|No| Update[PUT food]
    Update --> Save[Validate and update MongoDB]
    Save --> Refresh[Refresh food list]
```

## 6. Food Deletion

```mermaid
flowchart TD
    Start[Select delete] --> Confirm[Show confirmation]
    Confirm --> Choice{Confirmed?}
    Choice -->|No| Cancel[Cancel deletion]
    Choice -->|Yes| API[DELETE food]
    API --> Remove[Delete document]
    Remove --> Image{Food image exists?}
    Image -->|Yes| Cleanup[Delete image through configured storage]
    Image -->|No| Refresh
    Cleanup --> Refresh[Refresh food list]
```

## 7. Category Management

```mermaid
flowchart TD
    Start[Open categories] --> Action{Select action}
    Action -->|Create| Create[POST category]
    Action -->|Edit| Update[PUT category]
    Action -->|Delete| Delete{Category contains foods?}
    Delete -->|Yes| Block[Reject deletion or require reassignment]
    Delete -->|No| Remove[DELETE category]
    Create --> Refresh[Refresh categories]
    Update --> Refresh
    Remove --> Refresh
    Block --> Start
```

## 8. Image Uploading

```mermaid
flowchart TD
    Start[Select file] --> Type{Supported type?}
    Type -->|No| Error[Show unsupported type]
    Type -->|Yes| Size{Within size limit?}
    Size -->|No| Error
    Size -->|Yes| Preview[Show preview]
    Preview --> Upload[Upload to Cloudinary or local storage]
    Upload --> URL[Receive image URL]
    URL --> Save[Save URL in record]
```

## 9. QR Generation

```mermaid
flowchart TD
    Start[Open admin QR page] --> Request[Request QR generation]
    Request --> URL[Resolve configured public /menu URL]
    URL --> Generate[Generate QR code]
    Generate --> Persist[Store QRMenu URL and metadata]
    Persist --> Display[Display preview]
    Display --> Download[Administrator downloads QR]
```

## 10. Dashboard Analytics

```mermaid
flowchart TD
    Start[Open dashboard] --> API[GET analytics]
    API --> Count[Aggregate total, available, and unavailable foods]
    Count --> Category[Aggregate category distribution]
    Category --> Growth[Calculate menu growth if data supports it]
    Growth --> Charts[Render Recharts from database values]
    Charts --> Display[Show dashboard cards and charts]
```
