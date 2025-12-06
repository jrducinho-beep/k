// FishManager.js
import * as THREE from './three.min.js';

// Định nghĩa các loại cá
const FISH_TYPES = [
    { name: "Cá Nhỏ", weightMin: 0.1, weightMax: 1, strength: 0.5, color: 0xAAAAAA },
    { name: "Cá Trung", weightMin: 2, weightMax: 10, strength: 1.5, color: 0x00FF00 },
    { name: "Cá Vạn Cân", weightMin: 50, weightMax: 1000, strength: 5.0, color: 0xFF0000 }
];

export class FishManager {
    constructor(scene, world) {
        this.scene = scene;
        this.world = world; // Cannon-es world
        this.fishes = [];
        this.lurePosition = new THREE.Vector3(0, 0, 0); // Vị trí mồi
    }

    // Helper: Tạo mô hình cá đơn giản (placeholder)
    createFishModel(type) {
        const geometry = new THREE.CylinderGeometry(0, 0.5, 2, 4); // Hình nón đơn giản
        const material = new THREE.MeshPhongMaterial({ color: type.color, shininess: 100 });
        const fish = new THREE.Mesh(geometry, material);
        fish.rotation.x = Math.PI / 2; // Xoay để bơi theo mặt phẳng XZ
        
        // Lưu thuộc tính cá vào Mesh
        fish.userData = { 
            type: type.name, 
            weight: (Math.random() * (type.weightMax - type.weightMin) + type.weightMin).toFixed(2), 
            strength: type.strength 
        };
        
        // Ghi chú: Nếu dùng glTF, dùng GLTFLoader tại đây
        // loader.load('assets/fish.gltf', (gltf) => { scene.add(gltf.scene); });
        
        return fish;
    }

    spawnFish(count = 5) {
        for (let i = 0; i < count; i++) {
            const randomTypeIndex = Math.floor(Math.random() * FISH_TYPES.length);
            const fishType = FISH_TYPES[randomTypeIndex];
            const fish = this.createFishModel(fishType);
            
            // Spawn ngẫu nhiên trong khu vực nước
            fish.position.set(
                (Math.random() - 0.5) * 80,
                -2 + (Math.random() * 0.5), // Dưới mặt nước 
                (Math.random() - 0.5) * 80
            );
            
            this.scene.add(fish);
            this.fishes.push({ mesh: fish, target: fish.position.clone(), speed: 0.1 + Math.random() * 0.5 });
        }
    }

    updateLurePosition(position) {
        this.lurePosition.copy(position);
    }

    update(deltaTime) {
        const biteDistanceSq = 4 * 4; // Khoảng cách cắn câu (4 đơn vị)

        this.fishes.forEach(fishData => {
            const mesh = fishData.mesh;
            
            // AI bơi (Wander)
            const distanceToTarget = mesh.position.distanceTo(fishData.target);
            if (distanceToTarget < 5) {
                // Đặt mục tiêu mới ngẫu nhiên (trong phạm vi)
                fishData.target.set(
                    (Math.random() - 0.5) * 80, 
                    -2 + (Math.random() * 0.5), 
                    (Math.random() - 0.5) * 80
                );
            }
            
            // Di chuyển
            const direction = fishData.target.clone().sub(mesh.position).normalize();
            mesh.position.add(direction.multiplyScalar(fishData.speed * deltaTime));

            // Quay mặt về hướng di chuyển (giả lập)
            mesh.lookAt(fishData.target);
            mesh.rotateX(Math.PI / 2); // Cân bằng lại rotation do mô hình

            // Kiểm tra cá cắn mồi (Bite Check)
            if (!window.isHooked && this.lurePosition && mesh.position.distanceToSquared(this.lurePosition) < biteDistanceSq) {
                if (Math.random() < 0.005) { // 0.5% cơ hội cắn mỗi frame khi gần
                    window.isHooked = true;
                    window.hookedFish = mesh.userData;
                    
                    // Thông báo ra main.js
                    document.getElementById('status-message').textContent = `CÁ CẮN! ${window.hookedFish.type} - Kéo ngay!`;
                    document.getElementById('tension-container').classList.remove('hidden');
                    console.log(`Cá cắn! Loại: ${window.hookedFish.type}, Strength: ${window.hookedFish.strength}`);

                    // Dừng AI bơi
                    fishData.speed = 0; 
                    // Tạm thời loại bỏ mesh ra khỏi render, hoặc chỉ di chuyển theo mồi
                    // mesh.visible = false; 
                }
            }
        });
    }
}