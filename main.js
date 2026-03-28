import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, onValue, update, set, remove, increment } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

const SETTINGS = {
    playerCount: 7,
    adminPass: "1337",
    imposterPass: "666",
    sabotageCode: "7788",
    sabotageTime: 60,
    sabotageHint: "Код у Кабміні!",
    tasks: ["Завдання 1", "Завдання 2", "Завдання 3", "Завдання 4"]
};

const firebaseConfig = {
    apiKey: "AIzaSyDgLhMfQ420UjhmYOdToThgGjhR0svh3ec",
    authDomain: "amongus-4cf09.firebaseapp.com",
    databaseURL: "https://amongus-4cf09-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "amongus-4cf09",
    storageBucket: "amongus-4cf09.firebasestorage.app",
    messagingSenderId: "129165916721",
    appId: "1:129165916721:web:647171c01d6434f6733310"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

const myID = Math.random().toString(36).substr(2, 9);
let hasIConfirmed = false;
let sabTimerInterval = null;

// Рендер завдань
const container = document.getElementById('task-container');
SETTINGS.tasks.forEach((t, i) => {
    container.innerHTML += `<div class="task-card" id="card-${i}"><input type="checkbox" id="t-${i}" onchange="markDone(${i})"><label for="t-${i}">${t}</label></div>`;
});

window.markDone = (id) => {
    const cb = document.getElementById(`t-${id}`);
    if (cb.checked) {
        cb.disabled = true;
        document.getElementById(`card-${id}`).classList.add('done');
        update(ref(db, 'game'), { totalDone: increment(1) });
    }
};

// Функція звуку (спрощена для стабільності)
const playSnd = (id, action) => {
    const audio = document.getElementById(id);
    if (!audio) return;
    if (action === 'start') {
        audio.play().catch(() => console.warn("Звук заблоковано браузером"));
    } else {
        audio.pause();
        audio.currentTime = 0;
    }
};

// Запуск саботажу зрадником
window.triggerSabotage = () => {
    const endTime = Date.now() + (SETTINGS.sabotageTime * 1000);
    // Пишемо плоску структуру для швидкої синхронізації
    update(ref(db, 'game'), {
        isSabActive: true,
        sabEndTime: endTime,
        sabConfirms: null, // Очищуємо старі підтвердження
        sabSync: Date.now() // Сигнал для миттєвого оновлення
    });
    window.closePanels();
};

// Підтвердження коду гравцем
window.repairSabotage = () => {
    const val = document.getElementById('sab-repair-input').value;
    if (val === SETTINGS.sabotageCode) {
        update(ref(db, `game/sabConfirms`), { [myID]: true });
        hasIConfirmed = true;
        document.getElementById('repair-ui').style.display = 'none';
        document.getElementById('sab-needed').innerText = "Чекаємо напарника...";
    } else {
        alert("Невірно!");
    }
};

window.startMeeting = () => { update(ref(db, 'game'), { meetingSync: Date.now() }); };
window.resetGame = () => { remove(ref(db, 'game')).then(() => location.reload()); };
window.closePanels = () => { document.querySelectorAll('.overlay').forEach(el => el.style.display = 'none'); };

// Секретний вхід
document.getElementById('sec-trig').onclick = () => { document.getElementById('auth-panel').style.display = 'flex'; };
window.checkPass = () => {
    const p = document.getElementById('pass-input').value;
    if (p === SETTINGS.adminPass) document.getElementById('admin-panel').style.display = 'flex';
    if (p === SETTINGS.imposterPass) document.getElementById('sab-control').style.display = 'flex';
    document.getElementById('auth-panel').style.display = 'none';
    document.getElementById('pass-input').value = "";
};

let lastMeetingSync = 0;

// ГОЛОВНИЙ СЛУХАЧ
onValue(ref(db, 'game'), (snap) => {
    const d = snap.val() || {};
    
    // 1. Прогрес
    const totalNeeded = (SETTINGS.playerCount - 1) * SETTINGS.tasks.length;
    const progress = Math.min(((d.totalDone || 0) / totalNeeded) * 100, 100);
    document.getElementById('p-bar').style.width = progress + "%";

    // 2. Збір
    if (d.meetingSync && d.meetingSync > lastMeetingSync) {
        lastMeetingSync = d.meetingSync;
        playSnd('snd-meeting', 'start');
        alert("🚨 ЗБІР!");
    }

    // 3. Саботаж
    const sabOverlay = document.getElementById('sab-overlay');
    
    if (d.isSabActive === true) {
        // МИТТЄВА ПОЯВА
        requestAnimationFrame(() => {
            sabOverlay.style.display = 'flex';
        });
        
        playSnd('snd-alarm', 'start');
        document.getElementById('sab-hint-text').innerText = SETTINGS.sabotageHint;
        
        const confirms = d.sabConfirms ? Object.keys(d.sabConfirms).length : 0;
        document.getElementById('sab-needed').innerText = `Підтверджено: ${confirms} / 2`;

        // Вимкнення якщо двоє ввели
        if (confirms >= 2) {
            update(ref(db, 'game'), { isSabActive: false });
        }

        // Таймер
        if (!sabTimerInterval) {
            sabTimerInterval = setInterval(() => {
                const diff = d.sabEndTime - Date.now();
                const timerEl = document.getElementById('sab-timer');
                
                if (diff <= 0) {
                    clearInterval(sabTimerInterval);
                    timerEl.innerText = "00:00";
                    document.getElementById('sab-title').innerText = "ЗРАДНИК ПЕРЕМІГ!";
                    document.getElementById('repair-ui').style.display = 'none';
                    document.getElementById('restart-btn').style.display = 'block';
                    playSnd('snd-alarm', 'stop');
                } else {
                    const s = Math.floor(diff / 1000);
                    timerEl.innerText = `00:${s < 10 ? '0' : ''}${s}`;
                }
            }, 250);
        }
    } else {
        // ПОВНЕ СКИНУТИ ПРИ ВИМКНЕННІ
        clearInterval(sabTimerInterval);
        sabTimerInterval = null;
        hasIConfirmed = false;
        sabOverlay.style.display = 'none';
        document.getElementById('repair-ui').style.display = 'block';
        document.getElementById('restart-btn').style.display = 'none';
        document.getElementById('sab-title').innerText = "⚠️ ТРИВОГА ⚠️";
        playSnd('snd-alarm', 'stop');
    }
});
