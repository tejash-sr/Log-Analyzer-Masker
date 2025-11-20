# 🔑 How to Get and Configure Your Gemini API Key

## Step 1: Get Your Free Gemini API Key

1. Go to: **https://ai.google.dev/tutorials/setup**
2. Click **"Get API Key"** button
3. Sign in with your Google account (create one if needed)
4. Click **"Create API Key"** in new project
5. Copy your API key (it starts with `AIza...`)

## Step 2: Add to .env File

Open: `T:\project\ai-bug-tracker\server\.env`

Replace this line:
```
GEMINI_API_KEY="AIzaSyDR_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
```

With your actual key:
```
GEMINI_API_KEY="AIzaSyDR_your_actual_key_here_1234567890"
```

## Step 3: Restart the Server

The server will automatically use the new API key on restart.

## Features Enabled:

✅ Analyze existing masked logs from uploads
✅ Upload new log files for analysis
✅ Generate optimization insights
✅ Error identification and root cause analysis
✅ Severity classification
✅ Solution recommendations
