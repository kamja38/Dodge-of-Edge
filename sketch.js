// ==========================================
// 1. 화면 상태 제어 변수 (친구 코드 확장)
// ==========================================
let screenState = "TITLE"; // TITLE, LEVEL_SELECT, GAME_PLAY, ENDING
let popupState = "NONE";   // NONE, MANUAL, CUSTOM

// ==========================================
// 2. 게임 플레이 엔진 변수
// ==========================================
let gameTimer = 0;          // deltaTime을 누적할 타이머 (초 단위)
let angle = 0;              // 플레이어의 현재 각도 (0 ~ 360도)
const ROTATE_SPEED = 120;   // 1초당 회전할 각도 (120도씩 회전)
const TRACK_RADIUS = 150;   // 원형 궤도의 반지름
const EDGE_OFFSET = 8;      // 궤도선(두께6) 위에 딱 밀착되게 보일 미세 오프셋

let isOutside = false;      // 플레이어 위치 상태 (false: 안쪽선 밀착, true: 바깥쪽선 밀착)
let score = 0;
let lastSaveTime = 0;       // 사망 시 부활할 세이브포인트 시간

// [카운트다운 및 오디오 지연 랙 차단 시스템 변수]
let isCountingDown = false;    // 현재 카운트다운 중인지 여부
let countdownStartMillis = 0;  // 카운트다운이 시작된 실제 실시간(millis)
const COUNTDOWN_DURATION = 3000; // 카운트다운 총 시간 (3000ms = 3초)
let targetRespawnTime = 0;     // 부활할 목표 시간 저장용 임시 변수

// 공 커스텀 디자인용 색상 변수
let playerColor;

// 🔥 사운드 및 이미지 에셋 변수
let bgm;
let violinImg; // [복구] 바이올린 세이브포인트 이미지 변수

// ==========================================
// 3. 박자데이터
// ==========================================
const originalNotes = [
  3.50, 5.40, 6.61, 8.18, 9.84, 11.48, 14.83, 16.50, 18.27, 20.27, 21.54, 23.35, 24.99, 26.66, 28.34, 30.05, 31.81, 33.54, 34.45, 35.32, 37.03, 38.78, 40.45, 41.39, 42.29, 44.00, 45.60, 47.40, 49.12, 50.85, 52.57, 54.30, 56.00, 57.76, 59.43, 61.15, 62.07, 62.85, 64.53, 66.19, 67.92, 68.71, 69.59, 70.43, 71.27, 72.05, 72.91, 73.74, 74.54, 76.13, 77.77, 79.39, 80.97, 82.68, 84.31, 85.96, 87.68, 89.34, 90.91, 92.64, 94.23, 95.18, 95.99, 97.51, 99.26, 100.95, 102.64 
];

let obstacles = [];
const SPAWN_ADVANCE_TIME = 2.0; // 2초 전에 장애물이 미리 시야에 등장해 중심을 향해 좁혀옴

// ==========================================
// 4. 시스템 빌드 및 초기화
// ==========================================
function setup() {
  createCanvas(windowWidth, windowHeight);
  playerColor = color(255, 100, 100);     // 기본 공 색상 (빨간색)
  initObstacles();                        
}

function preload(){
  bgm = loadSound('A&T_music.mp3');
  violinImg = loadImage('A&T_violin.png'); // [복구] 바이올린 이미지 에셋 로드
}

function initObstacles() {
  obstacles = [];
  let currentLane = "OUTSIDE";
  
  for (let i = 0; i < originalNotes.length; i++) {
    let t = originalNotes[i];
    
    if (i > 0 && (t - originalNotes[i-1] >= 0.4)) {
      currentLane = (currentLane === "OUTSIDE") ? "INSIDE" : "OUTSIDE";
    }
    
    // 특정 노트 구간을 세이브포인트 바이올린으로 지정 (예: 47.40초, 74.54초 근처 노트)
    let isSave = (t === 47.40 || t === 74.54); 

    obstacles.push({
      hitTime: t,
      type: currentLane,
      isSavePoint: isSave,
      cleared: false
    });
  }
}

// 게임 플레이 리셋 시스템
function resetGamePlay(targetTime) {
  targetRespawnTime = targetTime;
  gameTimer = targetTime;
  angle = (targetTime * ROTATE_SPEED) % 360;
  isOutside = false;
  
  for (let obs of obstacles) {
    if (obs.hitTime >= targetTime) {
      obs.cleared = false;
    }
  }
  
  if (bgm) bgm.stop(); 
  
  isCountingDown = true;
  countdownStartMillis = millis();
}

function draw() {
  if (screenState === "GAME_PLAY") {
    background(15, 23, 42); 
  } else {
    background(253, 251, 241); 
  }

  if (screenState === "TITLE") {
    drawTitleScreen();
  } 
  else if (screenState === "LEVEL_SELECT") {
    drawLevelSelectScreen();
    if (popupState === "MANUAL") drawManualPopup();
    else if (popupState === "CUSTOM") drawCustomPopup();
  } 
  else if (screenState === "GAME_PLAY") {
    runGameEngine();
  } 
  else if (screenState === "ENDING") {
    drawEndingScreen();
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

// ==========================================
// 5. 게임 플레이 코어 엔진 구현 파트
// ==========================================
function runGameEngine() {
  
  // 카운트다운 진행 중 제어
  if (isCountingDown) {
    gameTimer = targetRespawnTime;
    angle = (gameTimer * ROTATE_SPEED) % 360;
    
    if (millis() - countdownStartMillis >= COUNTDOWN_DURATION) {
      isCountingDown = false;
      if (bgm) {
        if (targetRespawnTime > 0) {
          bgm.play();
          bgm.jump(targetRespawnTime); 
        } else {
          bgm.play(); 
        }
      }
    }
  } else {
    gameTimer += deltaTime / 1000; 
    angle = (gameTimer * ROTATE_SPEED) % 360;
  }

  // 곡이 끝나면 자동으로 엔딩 크레딧 화면으로 전환
  if (gameTimer > originalNotes[originalNotes.length - 1] + 2) {
    if (bgm) bgm.stop();
    screenState = "ENDING";
    return;
  }

  // 화면 중심점을 모니터 정중앙으로 이동
  translate(width / 2, height / 2);

  // 2. 하나의 메인 원 궤도선 그리기
  noFill();
  stroke(100, 200, 255, 180);
  strokeWeight(6); 
  ellipse(0, 0, TRACK_RADIUS * 2, TRACK_RADIUS * 2);

  // 3. 플레이어 물리 연산 및 그리기
  let playerR = isOutside ? TRACK_RADIUS + EDGE_OFFSET : TRACK_RADIUS - EDGE_OFFSET;
  let px = playerR * cos(radians(angle));
  let py = playerR * sin(radians(angle));

  noStroke();
  fill(playerColor);
  ellipse(px, py, 22, 22);

  // 4. 장애물 생성 및 판정 핸들러
  for (let obs of obstacles) {
    let timeLeft = obs.hitTime - gameTimer;

    if (timeLeft > -0.5 && timeLeft <= SPAWN_ADVANCE_TIME) {
      let obsAngle = angle + (timeLeft * ROTATE_SPEED);
      
      if (obs.isSavePoint) {
        // [🔥 바이올린 이미지 렌더링 복구 파트]
        push();
        rotate(radians(obsAngle));
        translate(TRACK_RADIUS, 0);
        rotate(radians(-obsAngle)); // 이미지가 누워있지 않고 똑바로 서 있게 역회전 보정
        
        // 시각적 피드백: 이미 획득한 세이브포인트는 투명하게 흐려짐
        if (obs.cleared) {
          tint(255, 80); 
        } else {
          noTint();
        }
        
        if (violinImg) {
          imageMode(CENTER);
          image(violinImg, 0, 0, 40, 40); // 40x40 크기로 이쁘게 출력
        } else {
          // 혹시 파일이 깨졌을 때를 대비한 백업 초록색 보석 도형
          rectMode(CENTER);
          fill(46, 204, 113);
          rect(0, 0, 16, 16);
        }
        pop();
        noTint(); // 이미지 틴트 설정 해제 (다른 이미지 간섭 방지)
        
        // 세이브포인트 터치 핸들러
        if (!isCountingDown && abs(timeLeft) < 0.05 && !obs.cleared) {
          lastSaveTime = obs.hitTime;
          obs.cleared = true;
          score += 100;
        }
      } else {
        // 일반 장애물 연출
        let obsR = (obs.type === "OUTSIDE") ? TRACK_RADIUS + EDGE_OFFSET : TRACK_RADIUS - EDGE_OFFSET;
        let ox = obsR * cos(radians(obsAngle));
        let oy = obsR * sin(radians(obsAngle));

        push();
        translate(ox, oy);
        rotate(radians(obsAngle) + (obs.type === "OUTSIDE" ? -PI/2 : PI/2));
        fill(255, 230, 0);
        triangle(-8, 6, 8, 6, 0, -10);
        pop();

        // 충돌 판정
        if (!isCountingDown && abs(timeLeft) < 0.04 && !obs.cleared) {
          let playerLaneState = isOutside ? "OUTSIDE" : "INSIDE";
          
          if (playerLaneState === obs.type) {
            resetGamePlay(lastSaveTime);
            break;
          } else {
            obs.cleared = true;
            score += 10;
          }
        }
      }
    }
  }

  // 카운트다운 UI 연출 레이어
  if (isCountingDown) {
    drawCountdownOverlay();
  }

  // 5. 인게임 스코어보드 UI 출력
  resetMatrix(); 
  fill(255);
  textSize(20);
  textAlign(LEFT, TOP);
  text("SCORE: " + score, 30, 30);
  text("TIME: " + gameTimer.toFixed(2) + "s", 30, 60);
  textSize(14);
  fill(100, 200, 255);
  text("부활 체크포인트: " + lastSaveTime.toFixed(2) + "s", 30, 90);
  
  textAlign(CENTER, BOTTOM);
  textSize(16);
  fill(255, 150);
  text("스페이스바: 안/밖 라인 변경  |  Esc: 스테이지 선택화면으로 돌아가기", width / 2, height - 30);
}

// 부활 시 3, 2, 1 화면 글씨 연출
function drawCountdownOverlay() {
  push();
  textAlign(CENTER, CENTER);
  
  let elapsed = millis() - countdownStartMillis;
  let remainingSec = ceil((COUNTDOWN_DURATION - elapsed) / 1000);
  let textBounce = 1 + ((elapsed % 1000) / 1000) * 0.4;
  
  if (remainingSec > 0) {
    textSize(50 * textBounce);
    fill(255, 215, 0); 
    text(remainingSec, 0, -10);
  } else {
    textSize(55);
    fill(0, 255, 200); 
    text("READY!", 0, -10);
  }
  pop();
}

// ==========================================
// 6. UI 화면 연출 파트 (친구 코드 계승 및 마감)
// ==========================================
function drawTitleScreen() {
  textAlign(CENTER, CENTER);
  fill(0);
  textSize(80);
  text("Dodge of Edge", width / 2, height / 2 - 30);
  
  textSize(20);
  fill(100);
  text("- 클릭하여 시작 -", width / 2, height / 2 + 100);
  
  textSize(20);
  fill(100);
  text("20261532 강민지, 20261538 김유성, 20262743 이은재", width/2, height/2 + 150);
}

function drawLevelSelectScreen() {
  textAlign(CENTER, CENTER);
  textSize(24);
  fill(120);
  text("이동할 스테이지를 선택하세요", width/2, height/2 - 200);

  drawButton(width / 2 - 120, height / 2 - 80, 240, 60, "Level 1 (BPM 연동)");
  drawButton(width / 2 - 120, height / 2 + 10, 240, 60, "Level 2 (향후 업로드)");

  drawButton(width / 2 - 150, height - 100, 120, 50, "매뉴얼");
  drawButton(width / 2 + 30, height - 100, 120, 50, "커스텀");
}

function drawButton(x, y, w, h, label) {
  push();
  fill(255);
  stroke(0);
  strokeWeight(2);
  rect(x, y, w, h, 10);
  fill(0);
  noStroke();
  textSize(16);
  textAlign(CENTER, CENTER);
  text(label, x + w / 2, y + h / 2);
  pop();
}

function drawManualPopup() {
  drawPopupBg();
  fill(0);
  textSize(30);
  text("Manual", width / 2, height / 2 - 100);
  textSize(18);
  text("원형 레일 선 위를 도는 장애물을 피하세요!\n\n[SPACEBAR] 키를 누르면\n선 안쪽 ↔ 바깥쪽으로 순간이동합니다.", width / 2, height / 2);
  fill(150);
  text("[닫으려면 화면 클릭]", width / 2, height / 2 + 130);
}

function drawCustomPopup() {
  drawPopupBg();
  fill(0);
  textSize(30);
  text("Ball Custom", width / 2, height / 2 - 110);
  textSize(14);
  fill(100);
  text("원하는 공의 색상을 클릭해 변경하세요.", width/2, height/2 - 70);
  
  let colors = [color(255, 100, 100), color(255, 165, 0), color(46, 204, 113), color(52, 152, 219), color(155, 89, 182)];
  for(let i=0; i<5; i++) {
    fill(colors[i]);
    ellipse(width/2 - 100 + (i*50), height/2, 35, 35);
  }
  fill(150);
  textSize(16);
  text("[닫으려면 화면 클릭]", width / 2, height / 2 + 130);
}

function drawPopupBg() {
  push();
  fill(255, 245);
  stroke(0);
  strokeWeight(3);
  rectMode(CENTER);
  rect(width / 2, height / 2, 500, 400, 20);
  pop();
}

function drawEndingScreen() {
  textAlign(CENTER, CENTER);
  fill(46, 204, 113);
  textSize(50);
  text("STAGE CLEARED!", width / 2, height / 2 - 80);
  
  fill(0);
  textSize(24);
  text("최종 획득 점수: " + score + " 점", width / 2, height / 2);
  
  textSize(16);
  fill(100);
  text("제작자 명: [20261532 강민지, 20261538 김유성, 20262743 이은재]\n 게임명: Dodge of Edge\n\n- 아무 곳이나 클릭하면 처음 화면으로 이동합니다 -", width / 2, height / 2 + 100);
}

// ==========================================
// 7. 통합 이벤트 핸들러 파트 (마우스 & 키보드)
// ==========================================
function mouseClicked() {
  if (screenState === "TITLE") {
    screenState = "LEVEL_SELECT";
    return;
  } 
  
  if (screenState === "LEVEL_SELECT") {
    if (popupState !== "NONE") {
      if (popupState === "CUSTOM" && mouseY > height/2 - 20 && mouseY < height/2 + 20) {
        let colors = [color(255, 100, 100), color(255, 165, 0), color(46, 204, 113), color(52, 152, 219), color(155, 89, 182)];
        for(let i=0; i<5; i++) {
          if (mouseX > width/2 - 117 + (i*50) && mouseX < width/2 - 83 + (i*50)) {
            playerColor = colors[i];
          }
        }
      }
      popupState = "NONE";
    } else {
      if (mouseX > width / 2 - 120 && mouseX < width / 2 + 120 && mouseY > height / 2 - 80 && mouseY < height / 2 - 20) {
        score = 0;
        lastSaveTime = 0;
        initObstacles();
        resetGamePlay(0);
        screenState = "GAME_PLAY";
      }
      else if (mouseX > width/2 - 150 && mouseX < width/2 - 30 && mouseY > height - 100 && mouseY < height - 50) {
        popupState = "MANUAL";
      }
      else if (mouseX > width/2 + 30 && mouseX < width/2 + 150 && mouseY > height - 100 && mouseY < height - 50) {
        popupState = "CUSTOM";
      }
    }
  }
  else if (screenState === "ENDING") {
    screenState = "TITLE";
  }
}

function keyPressed() {
  if (screenState === "GAME_PLAY" && !isCountingDown) {
    if (key === ' ') {
      isOutside = !isOutside;
    }
    if (keyCode === ESCAPE) {
      if (bgm) bgm.stop();
      screenState = "LEVEL_SELECT";
    }
  }
}