# ⚡ Debugify — AI-Powered Code Reviewer

Debugify is a high-performance, technical-minimalist web application designed to help developers ship **10x faster** by catching bugs, security vulnerabilities, and performance bottlenecks using state-of-the-art AI code analysis.

![Debugify Landing Page](Website.png)

![Debugify AI Code Analysis Workspace](Website1.png)

## ✨ Key Features

- **🚀 Instant AI Analysis**: Real-time code review powered by Meta Llama LLMs via high-speed Groq API.
- **🛠️ One-Click Fixes**: Apply fixes directly to your editor while preserving formatting, imports, and indentation.
- **🔍 Auto-Detect & Multi-Language**: Supports 16+ languages (JavaScript, TypeScript, Python, Java, C++, C, SQL, React JSX, Node.js, Go, Rust, PHP, HTML, CSS, Bash).
- **📊 Detailed System Reports**: Get health scores, time/space complexity breakdowns, severity badges, and structured optimization recommendations.
- **🔐 Persistent Authentication**: JWT-based session security with seamless localStorage token persistence across refreshes.
- **🎨 Technical Minimalist UI/UX**: Motion-enhanced design with Framer Motion, Monaco Code Editor, and interactive developer workspace.

## 🛠️ Technology Stack

### Frontend
- **React 18 + Vite**: Lightning-fast modern application build pipeline.
- **Vanilla CSS + TailwindCSS**: Glassmorphic technical minimalist design system.
- **Framer Motion**: Smooth motion design system and micro-interactions.
- **Monaco Editor**: VS Code-powered code editor experience with real-time highlighting.

### Backend
- **Node.js + Express**: Scalable REST API architecture with request rate-limiting.
- **MongoDB + Mongoose**: Database for user profiles, session tracking, and reviews.
- **Groq API**: High-throughput AI inference engine (`llama-4-scout-17b-16e-instruct` & `llama-3.1-8b-instant`).
- **JWT & bcryptjs**: Secure authentication and hashed password management.

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- [MongoDB](https://www.mongodb.com/) (Local instance or MongoDB Atlas)
- [Groq API Key](https://console.groq.com/)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/aryansingh0059/Debugify.git
   cd Debugify
   ```

2. **Setup Server**
   ```bash
   cd server
   npm install
   ```
   Create a `.env` file inside the `server/` directory:
   ```env
   PORT=5000
   MONGO_URI=your_mongodb_connection_string
   JWT_SECRET=your_jwt_secret_key
   GROQ_API_KEY=your_groq_api_key
   ```
   Start the server:
   ```bash
   npm start
   ```

3. **Setup Client**
   ```bash
   cd ../client
   npm install
   ```
   Create a `.env` file inside the `client/` directory:
   ```env
   VITE_API_URL=http://localhost:5000
   ```
   Start the client dev server:
   ```bash
   npm run dev
   ```

## 📖 Usage Flow

1. **Register / Login**: Create an account or sign in to persist your session.
2. **Input Code**: Paste code into the Monaco Editor or select an example snippet.
3. **Select Language**: Pick your target programming language or use **Auto Detect**.
4. **Analyze Code**: Click **⚡ ANALYZE CODE** to initiate real-time AI code inspection.
5. **Apply Fixes**: Review detected bugs, explanations, and click **APPLY FIX TO EDITOR** to update problematic lines instantly.

## 🛡️ License

Distributed under the MIT License. See `LICENSE` for more information.

---

Built with ⚡ by [Aryan Singh](https://github.com/aryansingh0059)