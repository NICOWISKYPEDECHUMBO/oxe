// Variáveis globais
let player; 
let currentVideoId = ''; 

// --- NOVAS VARIÁVEIS DE ÁUDIO ---
let audioContext;       
let analyser;           
let microphoneStream;   
let dataArray;          
let volumeMeter;        
let animationFrameId;   
let isAnalyzing = false; 

// Contadores de pontuação
let totalSamples = 0;
let singingSamples = 0;

// Sensibilidade ajustada para 1 (muito sensível)
const SINGING_THRESHOLD = 1; 

// --- VARIÁVEIS DO MODAL ---
let lastCalculatedScore = 0; 
let congratsModal;
let modalScoreText;
let modalPlayerName;
let modalSaveScoreBtn;
let fireworksContainer;
// --- FIM DAS VARIÁVEIS DO MODAL ---

// 1. CARREGAR A API DO YOUTUBE
function onYouTubeIframeAPIReady() {
    console.log("API do YouTube pronta.");
}

// 2. FUNÇÕES DO PLAYER
document.getElementById('load-video').addEventListener('click', () => {
    const url = document.getElementById('youtube-url').value;
    const videoId = getVideoIdFromUrl(url);
    
    if (videoId) {
        currentVideoId = videoId;
        if (player) {
            player.loadVideoById(videoId);
        } else {
            player = new YT.Player('player', {
                height: '390',
                width: '640',
                videoId: videoId,
                playerVars: { 'playsinline': 1, 'autoplay': 1, 'controls': 1 }
            });
        }
    } else {
        alert("URL do YouTube inválida ou não reconhecida.");
    }
});

function getVideoIdFromUrl(url) {
    const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
    const match = url.match(regex);
    return match ? match[1] : null;
}

// 3. FUNÇÕES DE LINKS SALVOS
const linksList = document.getElementById('links-list');
const saveLinkBtn = document.getElementById('save-link');

document.addEventListener('DOMContentLoaded', () => {
    loadSavedLinks();
    loadHallOfFame();
    volumeMeter = document.getElementById('volume-meter');
    
    congratsModal = document.getElementById('congrats-modal');
    modalScoreText = document.getElementById('modal-score-text');
    modalPlayerName = document.getElementById('modal-player-name');
    modalSaveScoreBtn = document.getElementById('modal-save-score');
    fireworksContainer = document.getElementById('fireworks-container');
    
    modalSaveScoreBtn.addEventListener('click', () => {
        const name = modalPlayerName.value;
        if (!name) {
            alert("Por favor, digite seu nome!");
            return;
        }
        
        saveScore(name, lastCalculatedScore);
        
        congratsModal.style.display = 'none';
        modalPlayerName.value = '';
        fireworksContainer.style.display = 'none'; 
    });
});

function loadSavedLinks() {
    linksList.innerHTML = '';
    const links = JSON.parse(localStorage.getItem('karaokeLinks')) || [];
    links.forEach((link, index) => {
        addLinkToList(link.id, link.url, index);
    });
}

function addLinkToList(videoId, url, index) {
    const li = document.createElement('li');
    li.innerHTML = `
        <span>${url.substring(0, 40)}...</span>
        <div>
            <button class="play-link" data-id="${videoId}">Tocar</button>
            <button class="delete-link" data-index="${index}">X</button>
        </div>
    `;
    linksList.appendChild(li);
}

saveLinkBtn.addEventListener('click', () => {
    const url = document.getElementById('youtube-url').value;
    if (currentVideoId && url) {
        const links = JSON.parse(localStorage.getItem('karaokeLinks')) || [];
        if (!links.some(link => link.id === currentVideoId)) {
            links.push({ id: currentVideoId, url: url });
            localStorage.setItem('karaokeLinks', JSON.stringify(links));
            loadSavedLinks();
        }
    } else {
        alert("Carregue um vídeo primeiro para poder salvá-lo.");
    }
});

linksList.addEventListener('click', (e) => {
    if (e.target.classList.contains('play-link')) {
        const videoId = e.target.dataset.id;
        currentVideoId = videoId;
        document.getElementById('youtube-url').value = `https://www.youtube.com/watch?v=${videoId}`;
        if (player) {
            player.loadVideoById(videoId);
        } else {
            player = new YT.Player('player', { videoId: videoId, autoplay: 1 });
        }
    }
    
    if (e.target.classList.contains('delete-link')) {
        const index = parseInt(e.target.dataset.index, 10);
        let links = JSON.parse(localStorage.getItem('karaokeLinks')) || [];
        links.splice(index, 1);
        localStorage.setItem('karaokeLinks', JSON.stringify(links));
        loadSavedLinks();
    }
});


// 4. FUNÇÕES DO HALL DA FAMA
const hallOfFameList = document.getElementById('hall-of-fame');
const clearHallBtn = document.getElementById('clear-hall');

function loadHallOfFame() {
    hallOfFameList.innerHTML = '';
    const scores = JSON.parse(localStorage.getItem('hallOfFame')) || [];
    scores.sort((a, b) => b.score - a.score);
    const top10 = scores.slice(0, 10);
    top10.forEach((entry, index) => {
        const li = document.createElement('li');
        li.innerHTML = `${index + 1}. ${entry.name} <span>${entry.score}</span>`;
        hallOfFameList.appendChild(li);
    });
}

function saveScore(name, score) {
    const scores = JSON.parse(localStorage.getItem('hallOfFame')) || [];
    scores.push({ name: name, score: score });
    scores.sort((a, b) => b.score - a.score);
    localStorage.setItem('hallOfFame', JSON.stringify(scores));
    
    loadHallOfFame();
    checkIfTop10(scores, name, score); 
}

function checkIfTop10(scores, name, score) {
    const top10 = scores.slice(0, 10);
    const isTop10 = top10.some(entry => entry.name === name && entry.score === score);
    
    if (isTop10) {
        alert(`Parabéns, ${name}! Você entrou no Top 10 com nota ${score}!`);
    }
}

clearHallBtn.addEventListener('click', () => {
    if (confirm("Tem certeza que deseja apagar TODO o Hall da Fama?")) {
        localStorage.removeItem('hallOfFame');
        loadHallOfFame();
    }
});


// 5. FUNÇÕES DE ANÁLISE DE ÁUDIO
document.getElementById('start-analysis').addEventListener('click', async () => {
    if (isAnalyzing) return; 
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        microphoneStream = stream;
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256; 
        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);
        dataArray = new Uint8Array(analyser.frequencyBinCount);
        
        totalSamples = 0;
        singingSamples = 0;
        isAnalyzing = true;
        document.getElementById('start-analysis').disabled = true;
        document.getElementById('stop-analysis').disabled = false;
        document.getElementById('score-display').textContent = 'Ouvindo...';

        analyzeVoice();

    } catch (err) {
        console.error("Erro ao acessar o microfone:", err);
        alert("Não foi possível acessar seu microfone. Verifique as permissões do navegador ou se o microfone está conectado.");
    }
});

document.getElementById('stop-analysis').addEventListener('click', () => {
    if (!isAnalyzing) return;
    
    isAnalyzing = false;
    cancelAnimationFrame(animationFrameId);
    
    if (microphoneStream) {
        microphoneStream.getTracks().forEach(track => track.stop());
    }
    if (audioContext) {
        audioContext.close();
    }
    
    document.getElementById('start-analysis').disabled = false;
    document.getElementById('stop-analysis').disabled = true;
    volumeMeter.value = 0;

    calculateAndShowScore();
});

function analyzeVoice() {
    if (!isAnalyzing) return;
    animationFrameId = requestAnimationFrame(analyzeVoice);
    analyser.getByteTimeDomainData(dataArray);
    
    let sum = 0;
    // ===============================================
    //           ✨ CORREÇÃO ESTÁ AQUI ✨
    // O loop 'for' foi corrigido
    // ===============================================
    for (let i = 0; i < dataArray.length; i++) { 
        sum += Math.abs(dataArray[i] - 128); 
    }
    // ===============================================

    let averageVolume = sum / dataArray.length; 
    volumeMeter.value = Math.min(100, averageVolume * 2); 
    
    totalSamples++;
    if (averageVolume > SINGING_THRESHOLD) {
        singingSamples++;
    }
}


// ===============================================
//          ✨ LÓGICA DA SORTE ✨
// ===============================================
function calculateAndShowScore() {
    let finalScore = 0;
    
    if (totalSamples === 0) {
        finalScore = 1.0; // Nota mínima se não houver dados
    } else {
        // Calcula a porcentagem de "esforço"
        const effortPercent = (singingSamples / totalSamples);
        
        // Define um limite de esforço (ex: 10% do tempo)
        const effortThreshold = 0.10; 

        if (effortPercent < effortThreshold) {
            // Se ficou quase 100% mudo (cantou menos de 10% do tempo)
            // Dá uma nota baixa aleatória, só para não ser 1.0
            finalScore = (Math.random() * 2) + 1; // Nota aleatória entre 1.0 e 3.0
        } else {
            // Se cantou mais de 10% do tempo... PARABÉNS!
            // Você destravou o sorteio! Nota alta aleatória.
            finalScore = (Math.random() * 6) + 4; // Nota aleatória entre 4.0 e 10.0
        }
    }
    
    // Arredonda a nota final
    let roundedScore = parseFloat(finalScore.toFixed(1)); 
    roundedScore = Math.max(1, Math.min(10, roundedScore)); // Garante 1-10
    
    lastCalculatedScore = roundedScore;
    
    document.getElementById('score-display').textContent = `Nota: ${roundedScore}`;
    modalScoreText.textContent = `Sua nota: ${roundedScore}`;
    
    // Verifica se mostra os fogos (nota 7.0 ou maior)
    if (roundedScore >= 7.0) {
        fireworksContainer.style.display = 'block';
    } else {
        fireworksContainer.style.display = 'none';
    }
    
    congratsModal.style.display = 'flex';
}