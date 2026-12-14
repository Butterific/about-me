
document.addEventListener("DOMContentLoaded", () => {
const intro = document.querySelector(".intro");
if (!intro) return;

// Skip animation if user prefers reduced motion
if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    intro.style.visibility = "visible";
    return;
}

// Collect all text nodes inside .intro while preserving HTML tags
const walker = document.createTreeWalker(intro, NodeFilter.SHOW_TEXT, null);
const textNodes = [];
let node;

while ((node = walker.nextNode())) {
    // Collapse source-code newlines/extra spaces into standard HTML spaces
    const cleanText = node.nodeValue.replace(/\s+/g, " ");
    if (cleanText.trim().length > 0) {
    textNodes.push({ node, fullText: cleanText });
    node.nodeValue = ""; // Clear text initially
    }
}

// Create the blinking cursor
const cursor = document.createElement("span");
cursor.className = "typing-cursor";
cursor.setAttribute("aria-hidden", "true");

intro.classList.add("is-typing");

let nodeIndex = 0;
let charIndex = 0;
const speed = 19; // Milliseconds per character (lower = faster)

function typeNext() {
    if (nodeIndex >= textNodes.length) {
    return;
    }

    const current = textNodes[nodeIndex];

    if (cursor.parentNode !== current.node.parentNode) {
    current.node.parentNode.insertBefore(cursor, current.node.nextSibling);
    }

    current.node.nodeValue += current.fullText[charIndex];
    charIndex++;

    if (charIndex < current.fullText.length) {
    setTimeout(typeNext, speed);
    } else {
    nodeIndex++;
    charIndex = 0;
    setTimeout(typeNext, 180);
    }
}

typeNext();
});
