# OETPN Visual Builder & Simulator

A browser-based visual editor and simulator for Object Enhanced Real Time Petri Nets. It supports building and simulating Petri nets with custom data types, guards, activations, and distributed execution across browser tabs.

## Requirements

- [Node.js](https://nodejs.org/) (version 18 or higher)

## Setup

1. Clone or download this repository
2. Open a terminal in the `oetpn-app` folder
3. Install dependencies:
   ```
   npm install
   ```

## Running the App

Start the development server:
```
npm run dev
```

The app can be opened in your browser at `http://localhost:5173`

## Opening Saved Nets

To open a saved Petri net (`.oetpn.json` file):
0. Run the app
1. Click the **"Load"** button in the top panel
2. Select your `.oetpn.json` file

The net will load into the canvas and you can simulate or edit it.

So far the app was optimized for building nets and simulating traffic (with the help of the Car type). 
