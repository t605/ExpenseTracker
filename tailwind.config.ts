import type { Config } from "tailwindcss";

// Dark SaaS Glass theme. Every colour comes from a CSS variable in app/globals.css,
// so the whole look can be changed in that one place.
const token = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    // Category and service colours are written in lib/, so Tailwind must read it too.
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: token("canvas"), // page background
        sunken: token("sunken"), // inputs, table headers, quiet areas
        surface: token("surface"), // cards and panels
        elevated: token("elevated"), // hover and raised parts
        glass: token("glass"), // the most raised layer
        line: token("line"), // borders
        ink: token("ink"), // main text
        soft: token("soft"), // secondary text
        muted: token("muted"), // hints and captions
        accent: {
          DEFAULT: token("accent"), // links, focus rings, active tab
          soft: token("accent-soft"), // text on the blue banner and info notes
          strong: token("accent-strong"), // filled buttons (white text stays readable)
          deep: token("accent-deep"), // filled buttons on hover
        },
        violet: {
          DEFAULT: token("violet"),
          strong: token("violet-strong"),
        },
        ok: { DEFAULT: token("ok"), soft: token("ok-soft"), strong: token("ok-strong") },
        warn: { DEFAULT: token("warn"), soft: token("warn-soft") },
        danger: {
          DEFAULT: token("danger"),
          soft: token("danger-soft"),
          strong: token("danger-strong"),
          deep: token("danger-deep"),
        },
      },
      borderRadius: {
        lg: "0.625rem",
        xl: "0.875rem",
        "2xl": "1rem",
      },
      boxShadow: {
        // A thin top highlight and a soft drop shadow: the "glass" depth, without blur behind text.
        sm: "inset 0 1px 0 0 rgb(255 255 255 / 0.05), 0 10px 30px -16px rgb(0 0 0 / 0.7)",
        lg: "inset 0 1px 0 0 rgb(255 255 255 / 0.06), 0 24px 60px -20px rgb(0 0 0 / 0.8)",
        xl: "inset 0 1px 0 0 rgb(255 255 255 / 0.06), 0 30px 80px -24px rgb(0 0 0 / 0.85)",
      },
    },
  },
  plugins: [],
};
export default config;
