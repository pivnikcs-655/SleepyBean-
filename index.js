
require('dotenv').config();

const { Client, GatewayIntentBits } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates
    ]
});

const TOKEN = process.env.DISCORD_TOKEN;
const AFK_CHANNEL_ID = process.env.AFK_CHANNEL_ID;
const AFK_MINUTES = 7;

const timers = new Map();

if (!TOKEN || !AFK_CHANNEL_ID) {
    console.error('Ошибка: проверь файл .env');
    process.exit(1);
}

client.once('ready', () => {
    console.log(`Бот ${client.user.tag} успешно запущен!`);
    console.log(`Время ожидания: ${AFK_MINUTES} минут`);
    console.log('Server Mute и Server Deafen не используются.');
});

client.on('voiceStateUpdate', async (oldState, newState) => {
    const member = newState.member;

    if (!member || member.user.bot) return;

    const userId = member.id;
    const guild = newState.guild;
    const key = `${guild.id}-${userId}`;

    const channelId = newState.channelId;

    // Проверяем, выключил ли участник микрофон или звук самостоятельно
    const shouldMove =
        channelId &&
        channelId !== AFK_CHANNEL_ID &&
        (newState.selfMute || newState.selfDeaf);

    const existing = timers.get(key);

    // Если участник включил микрофон и звук,
    // вышел из канала или оказался в AFK — отменяем таймер
    if (!shouldMove) {
        if (existing) {
            clearTimeout(existing.timer);
            timers.delete(key);
            console.log(`${member.user.tag}: таймер сброшен`);
        }
        return;
    }

    // Если таймер уже запущен в том же канале — оставляем его
    if (existing && existing.channelId === channelId) {
        return;
    }

    // Если участник перешёл в другой канал — перезапускаем таймер
    if (existing) {
        clearTimeout(existing.timer);
        timers.delete(key);
    }

    console.log(`${member.user.tag}: запущен таймер на 7 минут`);

    const timer = setTimeout(async () => {
        timers.delete(key);

        try {
            // Получаем актуальное состояние участника
            const currentMember = await guild.members.fetch(userId);
            const voice = currentMember.voice;

            // Проверяем, что участник всё ещё в том же канале
            // и всё ещё самостоятельно выключил микрофон или звук
            if (
                voice.channelId !== channelId ||
                (!voice.selfMute && !voice.selfDeaf)
            ) {
                return;
            }

            // Находим AFK-канал
            const afkChannel = await guild.channels.fetch(AFK_CHANNEL_ID);

            if (!afkChannel || !afkChannel.isVoiceBased()) {
                console.error('AFK-канал не найден или не является голосовым');
                return;
            }

            // Только перемещаем участника в AFK
            // Server Mute и Server Deafen НЕ включаем
            await voice.setChannel(
                afkChannel,
                'Пользователь неактивен 7 минут'
            );

            console.log(`${currentMember.user.tag}: перемещён в AFK`);

        } catch (error) {
            console.error('Ошибка:', error.message);
        }
    }, AFK_MINUTES * 60 * 1000);

    timers.set(key, { timer, channelId });
});

client.login(TOKEN);

