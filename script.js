// State
let isUpperCase = true;
let activeNumbers = new Set();
let activeConsonantLetters = new Set();
let activeSyllableConsonants = new Set();
let lastNumber = null;
let lastVowel = null;
let lastConsonant = null;
let lastSyllable = null;
let isSamplingCooldownActive = false;
let samplingCooldownTimeoutId = null;
let samplingCount = 0;
let isWritingCanvasEnabled = false;
let readingSpeedMultiplier = 0.6;
const writingCanvasInstances = new Map();
let writingLineWidthMultiplier = 1;

const WRITING_BASE_LINE_WIDTH_RATIO = 0.036;
const WRITING_BASE_MIN_LINE_WIDTH = 8;
const WRITING_BASE_MAX_LINE_WIDTH = 24;
const WRITING_ABSOLUTE_MIN_LINE_WIDTH = 2;
const WRITING_ABSOLUTE_MAX_LINE_WIDTH = 48;

// Interaction configuration
const SAMPLING_COOLDOWN_DURATION = 400; // milliseconds

// Data
const numbers = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const vowels = ['a', 'e', 'i', 'o', 'u'];
const consonants = ['b', 'c', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'ñ', 'p', 'q', 'r', 's', 't', 'v', 'w', 'x', 'y', 'z'];
const fonts = [
    // 'Comic Sans MS, cursive',
    'Arial Rounded MT Bold, Arial, sans-serif',
    'Verdana, sans-serif',
    'Georgia, serif',
    'Trebuchet MS, sans-serif',
    'Impact, fantasy',
    'Courier New, monospace',
    'Palatino Linotype, serif',
    'Century Gothic, sans-serif',
    'Tahoma, sans-serif',
    'Arial Black, sans-serif',
    // 'Brush Script MT, cursive'
];

// Utility Functions
function getRandomElement(array) {
    return array[Math.floor(Math.random() * array.length)];
}

function getRandomElementExcluding(array, excludeValue) {
    if (array.length <= 1) {
        return array[0];
    }
    
    let newElement;
    do {
        newElement = getRandomElement(array);
    } while (newElement === excludeValue);
    
    return newElement;
}

function applyCase(text) {
    return isUpperCase ? text.toUpperCase() : text.toLowerCase();
}

function clearSamplingCooldown() {
    isSamplingCooldownActive = false;
    if (samplingCooldownTimeoutId) {
        clearTimeout(samplingCooldownTimeoutId);
        samplingCooldownTimeoutId = null;
    }
    document.body.classList.remove('sampling-cooldown');
}

const samplingCounterElement = document.getElementById('samplingCounter');

function incrementSamplingCounter() {
    if (!samplingCounterElement) {
        return;
    }

    samplingCount += 1;
    samplingCounterElement.textContent = `Clics: ${samplingCount}`;
}

function startSamplingCooldown() {
    if (SAMPLING_COOLDOWN_DURATION <= 0) {
        return;
    }

    clearSamplingCooldown();
    isSamplingCooldownActive = true;
    document.body.classList.add('sampling-cooldown');
    samplingCooldownTimeoutId = setTimeout(() => {
        isSamplingCooldownActive = false;
        samplingCooldownTimeoutId = null;
        document.body.classList.remove('sampling-cooldown');
    }, SAMPLING_COOLDOWN_DURATION);
}

function isInteractionDisabled() {
    if (isSamplingCooldownActive) {
        return true;
    }

    if (typeof isEffectInCooldown === 'function' && isEffectInCooldown()) {
        return true;
    }

    return document.body.classList.contains('effects-active');
}

// Adaptive text sizing
function adjustTextSize(displayElement, randomizeFont = true) {
    const displayArea = displayElement.closest('.display-area');
    const text = displayElement.textContent;

    // Get container dimensions
    const containerWidth = displayArea.clientWidth;
    const containerHeight = displayArea.clientHeight;
    if (!containerWidth || !containerHeight) {
        return;
    }
    const textLength = text.length;
    
    // Estimate character width as a fraction of font size (average is ~0.6 for most fonts)
    const charWidthRatio = 0.6;
    
    // Fit both dimensions, including when the writing panel changes the layout.
    const readingOnly = displayArea.closest('.interaction-area.writing-disabled');
    const sizeRatio = readingOnly && textLength === 1 ? 0.9 : 0.7;
    const maxFontFromHeight = containerHeight * sizeRatio;
    const maxFontFromWidth = containerWidth * sizeRatio / (Math.max(textLength, 1) * charWidthRatio);
    let fontSize = Math.min(maxFontFromHeight, maxFontFromWidth);

    // Apply minimum constraint
    fontSize = Math.max(fontSize, 32);
    
    displayElement.style.fontSize = `${fontSize}px`;
    
    // Apply random font
    if (randomizeFont) {
        const selectedFont = getRandomElement(fonts);
        displayElement.style.fontFamily = selectedFont;
        console.log(`Text: "${text}" | Font: ${selectedFont}`);
    }
}

function setWritingCanvasEnabled(enabled) {
    isWritingCanvasEnabled = Boolean(enabled);
    interactionAreas.forEach((area) => {
        area.classList.toggle('writing-disabled', !isWritingCanvasEnabled);
    });

    if (isWritingCanvasEnabled) {
        requestAnimationFrame(() => {
            writingCanvasInstances.forEach((instance) => {
                instance.resize();
            });
        });
    }
}

function setWritingLineWidthMultiplier(multiplier) {
    const clampedMultiplier = Math.max(0.5, Math.min(2, Number(multiplier) || 1));
    writingLineWidthMultiplier = clampedMultiplier;

    writingCanvasInstances.forEach((instance) => {
        if (typeof instance.updateStrokeStyle === 'function') {
            instance.updateStrokeStyle();
        }
    });
}

function clearWritingCanvas(key) {
    const instance = writingCanvasInstances.get(key);
    if (instance) {
        instance.clear();
    }
}

function registerWritingCanvas(key, canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
        return;
    }

    const ctx = canvas.getContext('2d');
    const container = canvas.closest('.writing-panel');
    const eraseButton = container ? container.querySelector('.erase-button') : null;
    const state = { drawing: false };

    function applyStrokeStyle() {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1f1f1f';
        const baseWidth = Math.max(
            WRITING_BASE_MIN_LINE_WIDTH,
            Math.min(WRITING_BASE_MAX_LINE_WIDTH, canvas.width * WRITING_BASE_LINE_WIDTH_RATIO),
        );
        const adjustedWidth = Math.max(
            WRITING_ABSOLUTE_MIN_LINE_WIDTH,
            Math.min(WRITING_ABSOLUTE_MAX_LINE_WIDTH, baseWidth * writingLineWidthMultiplier),
        );
        ctx.lineWidth = adjustedWidth;
    }

    function resize() {
        const { clientWidth, clientHeight } = canvas;
        if (clientWidth === 0 || clientHeight === 0) {
            return;
        }

        canvas.width = clientWidth;
        canvas.height = clientHeight;
        applyStrokeStyle();
        ctx.beginPath();
    }

    resize();

    const getPoint = (event) => {
        const rect = canvas.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
        };
    };

    const handlePointerDown = (event) => {
        if (!isWritingCanvasEnabled) {
            return;
        }

        if (event.pointerType === 'touch' || event.pointerType === 'pen') {
            event.preventDefault();
        }

        state.drawing = true;
        ctx.beginPath();
        const { x, y } = getPoint(event);
        ctx.moveTo(x, y);
    };

    const handlePointerMove = (event) => {
        if (!state.drawing) {
            return;
        }

        if (event.pointerType === 'touch' || event.pointerType === 'pen') {
            event.preventDefault();
        }

        const { x, y } = getPoint(event);
        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const handlePointerUp = (event) => {
        if (!state.drawing) {
            return;
        }

        if (event.pointerType === 'touch' || event.pointerType === 'pen') {
            event.preventDefault();
        }

        state.drawing = false;
        ctx.beginPath();
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointerleave', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);

    const clear = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.beginPath();
    };

    if (eraseButton) {
        eraseButton.addEventListener('click', () => {
            clear();
        });
    }

    writingCanvasInstances.set(key, {
        clear,
        resize,
        updateStrokeStyle: () => {
            applyStrokeStyle();
            ctx.beginPath();
        },
    });
}

function initializeWritingCanvases() {
    registerWritingCanvas('numeros', 'numerosCanvas');
    registerWritingCanvas('vocales', 'vocalesCanvas');
    registerWritingCanvas('consonantes', 'consonantesCanvas');

    const handleResize = () => {
        writingCanvasInstances.forEach((instance) => {
            instance.resize();
        });
    };

    window.addEventListener('resize', handleResize);
    handleResize();
}

// Tab Switching
document.querySelectorAll('.tab-button').forEach(button => {
    button.addEventListener('click', () => {
        const tabName = button.dataset.tab;
        
        // Update buttons
        document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
        button.classList.add('active');
        
        // Update content
        document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
        document.getElementById(tabName).classList.add('active');

        const canvasInstance = writingCanvasInstances.get(tabName);
        if (canvasInstance) {
            requestAnimationFrame(() => {
                canvasInstance.resize();
            });
        }
    });
});

// Case Toggle
const caseToggle = document.getElementById('caseToggle');
const caseText = document.getElementById('caseText');
const settingsButton = document.getElementById('settingsButton');
const settingsMenu = document.getElementById('settingsMenu');
const effectsEnabledInput = document.getElementById('effectsEnabled');
const writingEnabledInput = document.getElementById('writingEnabled');
const writingThicknessInput = document.getElementById('writingThickness');
const writingThicknessValue = document.getElementById('writingThicknessValue');
const readingSpeedInput = document.getElementById('readingSpeed');
const readingSpeedValue = document.getElementById('readingSpeedValue');
const effectIntervalInput = document.getElementById('effectInterval');
const effectIntervalValue = document.getElementById('effectIntervalValue');
const effectDurationInput = document.getElementById('effectDuration');
const effectDurationValue = document.getElementById('effectDurationValue');
const cooldownDurationInput = document.getElementById('cooldownDuration');
const cooldownDurationValue = document.getElementById('cooldownDurationValue');
const interactionAreas = document.querySelectorAll('.interaction-area');

function formatMilliseconds(ms) {
    const seconds = ms / 1000;
    return Number.isInteger(seconds) ? seconds.toString() : seconds.toFixed(1);
}

function initializeSettingsMenu() {
    if (!settingsButton || !settingsMenu) {
        return;
    }

    const defaultSettings = typeof getEffectSettings === 'function'
        ? getEffectSettings()
        : { enabled: true, interval: 8, duration: 4000, cooldown: 1000 };

    if (effectsEnabledInput) {
        effectsEnabledInput.checked = defaultSettings.enabled;
        effectsEnabledInput.addEventListener('change', (event) => {
            if (typeof setEffectsEnabled === 'function') {
                setEffectsEnabled(event.target.checked);
            }
        });
    }

    if (writingEnabledInput) {
        writingEnabledInput.checked = isWritingCanvasEnabled;
        writingEnabledInput.addEventListener('change', (event) => {
            setWritingCanvasEnabled(event.target.checked);
        });
    }

    if (writingThicknessInput && writingThicknessValue) {
        const updateThicknessValue = (rawValue) => {
            const value = Math.max(50, Math.min(200, Math.round(Number(rawValue) || 100)));
            writingThicknessInput.value = value;
            writingThicknessValue.textContent = value;
            setWritingLineWidthMultiplier(value / 100);
        };

        updateThicknessValue(writingThicknessInput.value);
        writingThicknessInput.addEventListener('input', (event) => {
            updateThicknessValue(event.target.value);
        });
        writingThicknessInput.addEventListener('change', (event) => {
            updateThicknessValue(event.target.value);
        });
    }

    if (readingSpeedInput && readingSpeedValue) {
        const updateReadingSpeed = (rawValue) => {
            const value = Math.max(10, Math.min(100, Math.round(Number(rawValue) || 60)));
            readingSpeedInput.value = value;
            readingSpeedValue.textContent = value;
            readingSpeedMultiplier = value / 100;
        };

        updateReadingSpeed(readingSpeedInput.value);
        readingSpeedInput.addEventListener('input', (event) => {
            updateReadingSpeed(event.target.value);
        });
        readingSpeedInput.addEventListener('change', (event) => {
            updateReadingSpeed(event.target.value);
        });
    }

    if (effectIntervalInput && effectIntervalValue) {
        effectIntervalInput.value = defaultSettings.interval;
        effectIntervalValue.textContent = defaultSettings.interval;
        const handleIntervalChange = (event) => {
            const value = Math.max(1, Math.min(10, Math.round(Number(event.target.value) || 1)));
            event.target.value = value;
            effectIntervalValue.textContent = value;
            if (typeof setEffectInterval === 'function') {
                setEffectInterval(value);
            }
        };
        effectIntervalInput.addEventListener('change', handleIntervalChange);
        effectIntervalInput.addEventListener('input', handleIntervalChange);
    }

    if (effectDurationInput && effectDurationValue) {
        effectDurationInput.value = defaultSettings.duration;
        effectDurationValue.textContent = formatMilliseconds(defaultSettings.duration);
        const handleDurationInput = (event) => {
            const value = Math.max(500, Number(event.target.value) || 500);
            event.target.value = value;
            effectDurationValue.textContent = formatMilliseconds(value);
            if (typeof setEffectDuration === 'function') {
                setEffectDuration(value);
            }
        };
        effectDurationInput.addEventListener('input', handleDurationInput);
        effectDurationInput.addEventListener('change', handleDurationInput);
    }

    if (cooldownDurationInput && cooldownDurationValue) {
        cooldownDurationInput.value = defaultSettings.cooldown;
        cooldownDurationValue.textContent = formatMilliseconds(defaultSettings.cooldown);
        const handleCooldownInput = (event) => {
            const value = Math.max(0, Number(event.target.value) || 0);
            event.target.value = value;
            cooldownDurationValue.textContent = formatMilliseconds(value);
            if (typeof setEffectCooldown === 'function') {
                setEffectCooldown(value);
            }
        };
        cooldownDurationInput.addEventListener('input', handleCooldownInput);
        cooldownDurationInput.addEventListener('change', handleCooldownInput);
    }

    const closeSettingsMenu = () => {
        settingsMenu.classList.remove('open');
        settingsButton.setAttribute('aria-expanded', 'false');
    };

    settingsButton.addEventListener('click', (event) => {
        event.stopPropagation();
        const isOpen = settingsMenu.classList.toggle('open');
        settingsButton.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    settingsMenu.addEventListener('click', (event) => {
        event.stopPropagation();
    });

    document.addEventListener('click', (event) => {
        if (!settingsMenu.contains(event.target) && event.target !== settingsButton) {
            closeSettingsMenu();
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeSettingsMenu();
        }
    });
}

function updateCaseToggleLabel() {
    if (isUpperCase) {
        caseText.textContent = 'ABC → abc';
        caseToggle.setAttribute('aria-label', 'Cambiar a minúsculas');
    } else {
        caseText.textContent = 'abc → ABC';
        caseToggle.setAttribute('aria-label', 'Cambiar a mayúsculas');
    }
}

// Initialize case text to match default state
updateCaseToggleLabel();
initializeSettingsMenu();
setWritingCanvasEnabled(isWritingCanvasEnabled);
initializeWritingCanvases();

// Refit letters on menu toggles, tab changes and viewport resizing without changing fonts.
const readingAreaResizeObserver = new ResizeObserver((entries) => {
    entries.forEach(({ target }) => {
        adjustTextSize(target.querySelector('.letter-display'), false);
    });
});
interactionAreas.forEach((area) => {
    readingAreaResizeObserver.observe(area.querySelector('.display-area'));
});

caseToggle.addEventListener('click', () => {
    isUpperCase = !isUpperCase;
    updateCaseToggleLabel();

    // Update current display if there's content
    updateCurrentDisplay();
});

function updateCurrentDisplay() {
    const activeTab = document.querySelector('.tab-content.active');
    const displayArea = activeTab.querySelector('.letter-display');
    const currentText = displayArea.textContent;
    
    // Only update if it's a letter/syllable (not instructions)
    if (currentText && currentText.length <= 3 && /^[a-záéíóúñ]+$/i.test(currentText)) {
        displayArea.textContent = applyCase(currentText.toLowerCase());
        adjustTextSize(displayArea);
    }
}

// Números Tab
const numbersGrid = document.getElementById('numbersGrid');
const selectAllNumbersButton = document.getElementById('selectAllNumbers');
const selectNoNumbersButton = document.getElementById('selectNoNumbers');
const numberCheckboxes = [];

numbers.forEach((number) => {
    const item = document.createElement('div');
    item.className = 'number-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `number-${number}`;
    checkbox.value = number;
    checkbox.checked = true;
    activeNumbers.add(number);

    const label = document.createElement('label');
    label.htmlFor = `number-${number}`;
    label.textContent = number;

    checkbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            activeNumbers.add(number);
        } else {
            activeNumbers.delete(number);
        }
    });

    item.appendChild(checkbox);
    item.appendChild(label);
    numbersGrid.appendChild(item);
    numberCheckboxes.push(checkbox);
});

selectAllNumbersButton.addEventListener('click', () => {
    numberCheckboxes.forEach((checkbox) => {
        checkbox.checked = true;
        activeNumbers.add(checkbox.value);
    });
});

selectNoNumbersButton.addEventListener('click', () => {
    numberCheckboxes.forEach((checkbox) => {
        checkbox.checked = false;
    });
    activeNumbers.clear();
});

const numerosDisplay = document.getElementById('numerosDisplay');
numerosDisplay.addEventListener('click', () => {
    if (isInteractionDisabled()) {
        return;
    }
    const displayElement = numerosDisplay.querySelector('.letter-display');

    if (activeNumbers.size === 0) {
        displayElement.textContent = '¡Selecciona números!';
        adjustTextSize(displayElement);
        return;
    }

    const activeNumbersArray = Array.from(activeNumbers);
    const randomNumber = getRandomElementExcluding(activeNumbersArray, lastNumber);
    lastNumber = randomNumber;
    displayElement.textContent = randomNumber;
    adjustTextSize(displayElement);
    clearWritingCanvas('numeros');
    incrementSamplingCounter();
    startSamplingCooldown();
    triggerRandomEffect();
});

// Vocales Tab
const vocalesDisplay = document.getElementById('vocalesDisplay');
vocalesDisplay.addEventListener('click', () => {
    if (isInteractionDisabled()) {
        return;
    }
    const randomVowel = getRandomElementExcluding(vowels, lastVowel);
    lastVowel = randomVowel;
    const displayElement = vocalesDisplay.querySelector('.letter-display');
    displayElement.textContent = applyCase(randomVowel);
    adjustTextSize(displayElement);
    clearWritingCanvas('vocales');
    incrementSamplingCounter();
    startSamplingCooldown();
    triggerRandomEffect();
});

// Consonantes Tab
const consonantsTabGrid = document.getElementById('consonantsTabGrid');
const consonantTabCheckboxes = [];

consonants.forEach((consonant) => {
    const item = document.createElement('div');
    item.className = 'consonant-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `consonant-tab-${consonant}`;
    checkbox.value = consonant;
    checkbox.checked = true;
    activeConsonantLetters.add(consonant);

    const label = document.createElement('label');
    label.htmlFor = `consonant-tab-${consonant}`;
    label.textContent = consonant.toUpperCase();

    checkbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            activeConsonantLetters.add(consonant);
        } else {
            activeConsonantLetters.delete(consonant);
        }
    });

    item.appendChild(checkbox);
    item.appendChild(label);
    consonantsTabGrid.appendChild(item);
    consonantTabCheckboxes.push(checkbox);
});

const selectAllConsonantLettersButton = document.getElementById('selectAllConsonantLetters');
const deselectAllConsonantLettersButton = document.getElementById('deselectAllConsonantLetters');

selectAllConsonantLettersButton.addEventListener('click', () => {
    activeConsonantLetters.clear();
    consonantTabCheckboxes.forEach((checkbox) => {
        checkbox.checked = true;
        activeConsonantLetters.add(checkbox.value);
    });
});

deselectAllConsonantLettersButton.addEventListener('click', () => {
    consonantTabCheckboxes.forEach((checkbox) => {
        checkbox.checked = false;
    });
    activeConsonantLetters.clear();
});

const consonantesDisplay = document.getElementById('consonantesDisplay');
consonantesDisplay.addEventListener('click', () => {
    if (isInteractionDisabled()) {
        return;
    }
    const displayElement = consonantesDisplay.querySelector('.letter-display');

    if (activeConsonantLetters.size === 0) {
        displayElement.textContent = '¡Selecciona consonantes!';
        adjustTextSize(displayElement);
        return;
    }

    const activeConsonantLettersArray = Array.from(activeConsonantLetters);
    const randomConsonant = getRandomElementExcluding(activeConsonantLettersArray, lastConsonant);
    lastConsonant = randomConsonant;
    displayElement.textContent = applyCase(randomConsonant);
    adjustTextSize(displayElement);
    clearWritingCanvas('consonantes');
    incrementSamplingCounter();
    startSamplingCooldown();
    triggerRandomEffect();
});

// Sílabas Tab
// Initialize consonants grid
const syllableConsonantsGrid = document.getElementById('syllableConsonantsGrid');
const syllableConsonantCheckboxes = [];

consonants.forEach((consonant, index) => {
    const item = document.createElement('div');
    item.className = 'consonant-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `syllable-consonant-${consonant}`;
    checkbox.value = consonant;
    // Only the first consonant (b) is checked by default
    checkbox.checked = (index === 0);
    if (index === 0) {
        activeSyllableConsonants.add(consonant);
    }

    const label = document.createElement('label');
    label.htmlFor = `syllable-consonant-${consonant}`;
    label.textContent = consonant.toUpperCase();

    checkbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            activeSyllableConsonants.add(consonant);
        } else {
            activeSyllableConsonants.delete(consonant);
        }
    });

    item.appendChild(checkbox);
    item.appendChild(label);
    syllableConsonantsGrid.appendChild(item);
    syllableConsonantCheckboxes.push(checkbox);
});

const selectAllSyllableConsonantsButton = document.getElementById('selectAllSyllableConsonants');
const deselectAllSyllableConsonantsButton = document.getElementById('deselectAllSyllableConsonants');

selectAllSyllableConsonantsButton.addEventListener('click', () => {
    activeSyllableConsonants.clear();
    syllableConsonantCheckboxes.forEach((checkbox) => {
        checkbox.checked = true;
        activeSyllableConsonants.add(checkbox.value);
    });
});

deselectAllSyllableConsonantsButton.addEventListener('click', () => {
    syllableConsonantCheckboxes.forEach((checkbox) => {
        checkbox.checked = false;
    });
    activeSyllableConsonants.clear();
});

const silabasDisplay = document.getElementById('silabasDisplay');
silabasDisplay.addEventListener('click', () => {
    if (isInteractionDisabled()) {
        return;
    }
    if (activeSyllableConsonants.size === 0) {
        const displayElement = silabasDisplay.querySelector('.letter-display');
        displayElement.textContent = '¡Selecciona consonantes!';
        adjustTextSize(displayElement);
        return;
    }

    const activeSyllableConsonantsArray = Array.from(activeSyllableConsonants);
    const randomConsonant = getRandomElement(activeSyllableConsonantsArray);
    const randomVowel = getRandomElement(vowels);
    let syllable = randomConsonant + randomVowel;

    // Ensure we don't repeat the same syllable
    if (activeSyllableConsonantsArray.length > 1 || vowels.length > 1) {
        while (syllable === lastSyllable) {
            const newConsonant = getRandomElement(activeSyllableConsonantsArray);
            const newVowel = getRandomElement(vowels);
            syllable = newConsonant + newVowel;
        }
    }
    
    lastSyllable = syllable;
    const displayElement = silabasDisplay.querySelector('.letter-display');
    displayElement.textContent = applyCase(syllable);
    adjustTextSize(displayElement);
    incrementSamplingCounter();
    startSamplingCooldown();
    triggerRandomEffect();
});

// Tab 3 - Palabras
const palabrasDisplayArea = document.getElementById('palabrasDisplay');
const letterSlider = document.getElementById('letterSlider');
const sliderValue = document.getElementById('sliderValue');
const nextWordButton = document.getElementById('nextWordButton');
const listenWordButton = document.getElementById('listenWordButton');

let allWords = [];
let lastWord = '';
let spanishVoice = null;
let activeWordUtterance = null;

const isSpeechSynthesisSupported = (
    'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
);

function updateSpanishVoice() {
    if (!isSpeechSynthesisSupported) {
        return;
    }

    const voices = window.speechSynthesis.getVoices();
    spanishVoice = voices.find(voice => voice.lang.toLowerCase() === 'es-es')
        || voices.find(voice => voice.lang.toLowerCase().startsWith('es'))
        || null;
}

function setListenButtonReady(isReady) {
    listenWordButton.disabled = !isReady || !isSpeechSynthesisSupported;
}

function finishWordSpeech(utterance) {
    if (activeWordUtterance !== utterance) {
        return;
    }

    activeWordUtterance = null;
    listenWordButton.classList.remove('is-speaking');
    listenWordButton.setAttribute('aria-label', 'Escuchar palabra');
    setListenButtonReady(Boolean(lastWord));
}

function stopWordSpeech() {
    if (!isSpeechSynthesisSupported || !activeWordUtterance) {
        return;
    }

    const utterance = activeWordUtterance;
    activeWordUtterance = null;
    window.speechSynthesis.cancel();
    listenWordButton.classList.remove('is-speaking');
    listenWordButton.setAttribute('aria-label', 'Escuchar palabra');
    setListenButtonReady(Boolean(lastWord));

    utterance.onend = null;
    utterance.onerror = null;
}

if (isSpeechSynthesisSupported) {
    updateSpanishVoice();
    window.speechSynthesis.addEventListener('voiceschanged', updateSpanishVoice);
} else {
    listenWordButton.title = 'La lectura en voz alta no está disponible en este navegador';
}

// Load words from file
async function loadWords() {
    try {
        const response = await fetch('most-common-spanish-safe-words.txt');
        const text = await response.text();
        allWords = text.split('\n')
            .map(word => word.trim())
            .filter(word => word.length > 0 && word.length >= 3 && word.length <= 10);
        
        console.log(`Loaded ${allWords.length} words`);
        nextWordButton.disabled = false;
        const displayElement = palabrasDisplayArea.querySelector('.letter-display');
        displayElement.textContent = 'Pulsa Siguiente';
        adjustTextSize(displayElement);
    } catch (error) {
        console.error('Error loading words:', error);
        const displayElement = palabrasDisplayArea.querySelector('.letter-display');
        displayElement.textContent = 'Error al cargar palabras';
    }
}

// Filter words by length
function getWordsByLength(length) {
    return allWords.filter(word => word.length === length);
}

// Update slider value display
letterSlider.addEventListener('input', () => {
    sliderValue.textContent = letterSlider.value;
    // Reset last word when slider changes
    lastWord = '';
});

nextWordButton.addEventListener('click', () => {
    if (isInteractionDisabled()) {
        return;
    }
    const displayElement = palabrasDisplayArea.querySelector('.letter-display');
    
    if (allWords.length === 0) {
        displayElement.textContent = 'Cargando palabras…';
        return;
    }
    
    const length = parseInt(letterSlider.value);
    const availableWords = getWordsByLength(length);
    
    if (availableWords.length === 0) {
        displayElement.textContent = 'No hay palabras disponibles';
        lastWord = '';
        setListenButtonReady(false);
        return;
    }
    
    stopWordSpeech();
    const word = getRandomElementExcluding(availableWords, lastWord);
    lastWord = word;
    displayElement.textContent = isUpperCase ? word.toUpperCase() : word;
    setListenButtonReady(true);
    adjustTextSize(displayElement);
    incrementSamplingCounter();
    startSamplingCooldown();
    triggerRandomEffect();
});

listenWordButton.addEventListener('click', () => {
    if (!lastWord || !isSpeechSynthesisSupported || activeWordUtterance) {
        return;
    }

    updateSpanishVoice();
    const utterance = new SpeechSynthesisUtterance(lastWord);
    utterance.lang = 'es-ES';
    utterance.rate = readingSpeedMultiplier;

    if (spanishVoice) {
        utterance.voice = spanishVoice;
    }

    activeWordUtterance = utterance;
    listenWordButton.disabled = true;
    listenWordButton.classList.add('is-speaking');
    listenWordButton.setAttribute('aria-label', 'Reproduciendo palabra');
    utterance.onend = () => finishWordSpeech(utterance);
    utterance.onerror = () => finishWordSpeech(utterance);

    window.speechSynthesis.speak(utterance);
});

// Load words when page loads
loadWords();
