// main.js
import * as THREE from './three.min.js';
import { FishManager } from './FishManager.js';

// Global State
window.gameState = 'aiming'; // 'aiming', 'charging', 'casting', 'fishing', 'reeling'
window.isHooked = false;
window.hookedFish = null;
let currentCastingPower = 0;
let currentTension = 0;
const MAX_TENSION = 100;

// Modules/Managers
let scene, camera, renderer;
let fishManager;
let physicsWorld;
let clock;
let lureMesh;
let fishingLine;
let rodMesh;

// Save Manager (localStorage)
const SaveManager = {
    load: () => JSON.parse(localStorage.getItem('fishingGameStats')) || { money: 0, totalWeight: 0 },
    save: (stats) => localStorage.setItem('fishingGameStats', JSON.stringify(stats)),
    stats: { money: 0, totalWeight: 0 }
};

// UI Manager
const UIManager = {
    updateHUD: (stats) => {
        document.getElementById('money-display').textContent = stats.money.toFixed(2);
        document.getElementById('weight-display').textContent = stats.totalWeight.toFixed(2);
    },
    showMessage: (message) => {
        const msgElement = document.getElementById('status-message');
        msgElement.textContent = message;
        msgElement.classList.remove('hidden');
    },
    hideMessage: () => {
        document.getElementById('status-message').classList.add('hidden');
    },
    updateCastingBar: (power) => {
        const bar = document.getElementById('casting-power-container');
        const fill = document.getElementById('casting-power-fill');
        fill.style.width = `${power}%`;
        bar.classList.remove('hidden');
    },
    hideCastingBar: () => {
        document.getElementById('casting-power-container').classList.add('hidden');
    },
    updateTensionBar: (tension, safeZonePos, strength) => {
        const container = document.getElementById('tension-container');
        const fill = document.getElementById('tension-fill');
        const safeZone = document.getElementById('safe-zone');
        const pointer = document.getElementById('tension-pointer');
        
        container.classList.remove('hidden');
        fill.style.width = `${tension}%`;
        
        // Vùng an toàn di chuyển dựa trên sức mạnh cá
        safeZonePos = (35 + Math.sin(Date.now() / (1500 / strength)) * 30);
        safeZone.style.left = `${safeZonePos}%`;

        // Con trỏ Tension (Player Controlled)
        const tensionPointerPosition = (currentTension / MAX_TENSION) * 100;
        pointer.style.left = `${tensionPointerPosition}%`;

        // Check an toàn
        if (tensionPointerPosition > safeZonePos && tensionPointerPosition < safeZonePos + 30) {
            container.style.borderColor = 'lime'; // Màu xanh khi an toàn
        } else {
            container.style.borderColor = 'yellow';
        }
    },
    hideTensionBar: () => {
        document.getElementById('tension-container').classList.add('hidden');
    }
};

// --- INIT SCENE ---
function init() {
    // 1. Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB); // Sky Blue

    // 2. Camera setup
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 15, 30); // Góc nhìn ban đầu
    camera.lookAt(0, 0, 0);

    // 3. Renderer
    renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas'), antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);

    // 4. Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(50, 100, 50);
    scene.add(directionalLight);
    
    // 5. Physics World (Cannon-es)
    physicsWorld = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    
    // 6. Water Plane (Dùng Plane đơn giản và vật liệu)
    const waterGeometry = new THREE.PlaneGeometry(100, 100, 100, 100);
    // Placeholder Material, có thể thay bằng WaterShader của Three.js
    const waterMaterial = new THREE.MeshPhongMaterial({ color: 0x0066ff, transparent: true, opacity: 0.8, shininess: 50 });
    const water = new THREE.Mesh(waterGeometry, waterMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0;
    scene.add(water);

    // 7. Rod and Lure (Placeholder - Geometry)
    rodMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.5, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x8B4513 })
    );
    rodMesh.position.set(0, 10, 10);
    rodMesh.rotation.x = -Math.PI / 4;
    scene.add(rodMesh);

    lureMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff0000 })
    );
    lureMesh.position.set(0, 0, 0); // Ban đầu đặt tại gốc
    scene.add(lureMesh);
    
    // 8. Fishing Line (Dây câu)
    const lineGeometry = new THREE.BufferGeometry();
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xffffff });
    fishingLine = new THREE.Line(lineGeometry, lineMaterial);
    scene.add(fishingLine);

    // 9. Managers
    fishManager = new FishManager(scene, physicsWorld);
    fishManager.spawnFish(10);
    clock = new THREE.Clock();

    // 10. Load Saved State
    SaveManager.stats = SaveManager.load();
    UIManager.updateHUD(SaveManager.stats);

    // 11. Event Listeners
    window.addEventListener('resize', onWindowResize);
    document.getElementById('gameCanvas').addEventListener('mousedown', handleMouseDown);
    document.getElementById('gameCanvas').addEventListener('mouseup', handleMouseUp);
    document.getElementById('toggle-camera').addEventListener('click', toggleCamera);
    document.getElementById('toggle-music').addEventListener('click', toggleMusic);
    
    UIManager.showMessage("Nhấn và giữ chuột để Quăng Câu...");
    animate();
}

// --- INPUT MANAGER (Logic Quăng/Kéo) ---
function handleMouseDown(event) {
    if (window.gameState === 'aiming') {
        window.gameState = 'charging';
        currentCastingPower = 0;
        UIManager.updateCastingBar(currentCastingPower);
        UIManager.showMessage("Giữ để tích lực Quăng...");
    } else if (window.gameState === 'fishing' && window.isHooked) {
        window.gameState = 'reeling';
        UIManager.showMessage("ĐANG KÉO! Giữ lực căng trong vùng an toàn.");
    }
}

function handleMouseUp(event) {
    if (window.gameState === 'charging') {
        castLure(currentCastingPower);
    } else if (window.gameState === 'reeling') {
        window.gameState = 'fishing';
        UIManager.showMessage("Thả lỏng... Cá có thể vùng vẫy.");
    }
}

// --- ROD CONTROLLER (Casting Logic) ---
let lureVelocity = new THREE.Vector3();

function castLure(power) {
    window.gameState = 'casting';
    UIManager.hideCastingBar();
    UIManager.showMessage("Mồi đang bay...");
    
    // Tính toán lực quăng
    const force = power / 100 * 30; // Max force 30
    
    // Hướng quăng (Tạm thời là hướng Camera)
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction); 
    
    // Bắt đầu từ đầu cần câu
    const rodEnd = new THREE.Vector3(0, 10, 10);
    lureMesh.position.copy(rodEnd);
    
    // Lực quăng (lên + theo hướng)
    lureVelocity.copy(direction).multiplyScalar(force);
    lureVelocity.y += force / 2; // Thêm lực nâng

    // Giả lập va chạm physics cho mồi (Cannon-es body) - Tạm thời dùng Euler tích phân đơn giản
    // Khởi tạo Cannon body cho mồi tại đây nếu cần
}

// --- GAME LOOP ---
function animate() {
    requestAnimationFrame(animate);

    const deltaTime = clock.getDelta();

    // 1. Physics (nếu có Cannon-es body)
    // physicsWorld.step(1 / 60, deltaTime);

    // 2. Logic theo Game State
    switch (window.gameState) {
        case 'charging':
            currentCastingPower = Math.min(100, currentCastingPower + deltaTime * 50); // Sạc 2 giây
            UIManager.updateCastingBar(currentCastingPower);
            break;

        case 'casting':
            // Giả lập lực hút (gravity) đơn giản
            lureVelocity.y -= 9.82 * deltaTime * 0.2; // Gravity
            lureMesh.position.add(lureVelocity.clone().multiplyScalar(deltaTime));

            // Cập nhật vị trí dây câu
            updateFishingLine();

            // Va chạm mặt nước (Y <= 0)
            if (lureMesh.position.y <= 0) {
                lureMesh.position.y = 0;
                lureVelocity.set(0, 0, 0);
                window.gameState = 'fishing';
                UIManager.showMessage("Mồi đã xuống nước. Chờ cá cắn!");
                fishManager.updateLurePosition(lureMesh.position);
            }
            break;
            
        case 'fishing':
            // Cập nhật vị trí dây câu tại mồi
            updateFishingLine();
            fishManager.updateLurePosition(lureMesh.position);
            break;
            
        case 'reeling':
            handleReeling(deltaTime);
            updateFishingLine();
            break;
    }

    // 3. Fish AI
    fishManager.update(deltaTime);

    // 4. Render
    renderer.render(scene, camera);
}

// Cập nhật dây câu
function updateFishingLine() {
    // Đầu cần câu (tĩnh)
    const rodTipPosition = new THREE.Vector3().copy(rodMesh.position);
    rodTipPosition.y += 5; // Giả lập đầu cần
    
    const positions = [
        rodTipPosition.x, rodTipPosition.y, rodTipPosition.z,
        lureMesh.position.x, lureMesh.position.y, lureMesh.position.z,
    ];

    fishingLine.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    fishingLine.geometry.attributes.position.needsUpdate = true;
}

// --- REELING MECHANIC (Cơ chế kéo) ---
function handleReeling(deltaTime) {
    if (!window.hookedFish) return;

    const fishStrength = window.hookedFish.strength;
    let tensionChange = 0;
    
    // 1. Lực kéo của người chơi (Tăng/Giảm khi giữ chuột/thả)
    // Trong state 'reeling' (giữ chuột): Lực kéo Tăng
    tensionChange += 5; 

    // 2. Lực vùng vẫy của cá (Giả lập bằng hàm sóng)
    const fishForce = Math.sin(Date.now() / 500) * fishStrength * 5;
    tensionChange += fishForce; 
    
    currentTension += tensionChange * deltaTime;
    
    // Giới hạn lực căng (0 - MAX_TENSION)
    currentTension = Math.min(Math.max(currentTension, 0), MAX_TENSION + 20); // Cho phép quá 1 chút trước khi đứt
    
    // Kiểm tra Thắng/Thua
    const tensionPercent = (currentTension / MAX_TENSION) * 100;
    
    UIManager.updateTensionBar(tensionPercent, 0, fishStrength);

    // 1. Thua: Dây đứt
    if (currentTension > MAX_TENSION * 1.2) {
        endFishing(false, "DÂY ĐỨT! Cá quá mạnh.");
        return;
    }
    
    // 2. Thắng: Giữ tension trong vùng an toàn khi kéo (giữ chuột)
    const safeZonePos = (35 + Math.sin(Date.now() / (1500 / fishStrength)) * 30);
    const isSafe = tensionPercent >= safeZonePos && tensionPercent <= safeZonePos + 30;
    
    if (isSafe) {
        // Kéo cá lên: Tăng tốc độ mồi di chuyển về phía cần câu
        lureMesh.position.lerp(rodMesh.position, deltaTime * 0.5); 
        
        // Check khoảng cách: Nếu cá gần cần câu
        if (lureMesh.position.distanceTo(rodMesh.position) < 5) {
            endFishing(true, `BẮT ĐƯỢC CÁ! Loại: ${window.hookedFish.type}, Cân: ${window.hookedFish.weight} kg`);
        }
    } else {
        // Cá vùng vẫy: đẩy mồi ra xa một chút
        lureMesh.position.x += Math.random() * 0.1 - 0.05;
        lureMesh.position.z += Math.random() * 0.1 - 0.05;
    }
}

// Kết thúc quá trình câu
function endFishing(success, message) {
    UIManager.showMessage(message);
    UIManager.hideTensionBar();
    
    if (success) {
        const weight = parseFloat(window.hookedFish.weight);
        SaveManager.stats.totalWeight += weight;
        SaveManager.stats.money += weight * 10;
        SaveManager.save(SaveManager.stats);
        UIManager.updateHUD(SaveManager.stats);
    }
    
    // Reset state
    window.gameState = 'aiming';
    window.isHooked = false;
    window.hookedFish = null;
    currentTension = 0;
    
    // Dịch chuyển mồi về vị trí an toàn
    lureMesh.position.set(0, -100, 0); 
    
    // Sau 5 giây quay lại aiming
    setTimeout(() => {
        UIManager.showMessage("Nhấn và giữ chuột để Quăng Câu...");
    }, 5000);
}

// --- UTILITY/SETUP ---
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

let isThirdPerson = true;
function toggleCamera() {
    isThirdPerson = !isThirdPerson;
    if (isThirdPerson) {
        camera.position.set(0, 15, 30);
        camera.lookAt(0, 0, 0);
        document.getElementById('toggle-camera').textContent = "Đổi Góc Camera (Thứ Ba)";
    } else {
        camera.position.set(0, 5, 0); // Góc nhìn thứ nhất (gần mặt nước)
        camera.lookAt(0, 0, -10);
        document.getElementById('toggle-camera').textContent = "Đổi Góc Camera (Thứ Nhất)";
    }
}

function toggleMusic() {
    alert("Tính năng phát nhạc chưa được cài đặt! (Cần AudioListener và AudioLoader)");
    // Code thực hiện:
    // if (audio.isPlaying) audio.pause(); else audio.play();
}

// Khởi chạy game
init();