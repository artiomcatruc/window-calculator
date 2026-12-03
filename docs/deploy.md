# Запуск на сервере

Платятся только сервер и домен. На сервере три контейнера:

- `caddy` – сайт, HTTPS, логин и пароль; единственный, кто виден снаружи (порты 80 и 443);
- `api` – сервер приложения и база SQLite, без выхода в интернет;
- `backup` – каждую ночь после 3:00 делает зашифрованную копию базы.

## Что нужно

- VPS с Ubuntu 24.04: 1 ядро, 2 ГБ памяти, 20 ГБ диска.
- Домен.
- По желанию – аккаунт Cloudflare для бесплатного хранилища R2.

## 1. Ключ для копий – на своём компьютере

```sh
infra/backup-key.sh
```

Файл `wc-backup-key.txt` открывает копии базы. На сервер он не попадает. Храните его в двух
местах: если он потеряется, копии не открыть. Для сервера нужна только строка `age1…`.

## 2. Домен

A-запись домена на IP сервера. AAAA-запись – только если IPv6 на сервере работает. Без верной
записи Caddy не получит сертификат.

## 3. Сервер

Вход только по SSH-ключу. Не закрывайте текущее окно, пока не проверите вход в новом.

```sh
apt update && apt upgrade -y
apt install -y ufw unattended-upgrades git
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw enable

printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' \
  > /etc/ssh/sshd_config.d/00-keys-only.conf
sshd -t && systemctl reload ssh
```

Docker – по [официальной инструкции](https://docs.docker.com/engine/install/ubuntu/), вместе с
`docker-compose-plugin`.

Если памяти меньше 2 ГБ, для сборки нужен swap:

```sh
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

## 4. Приложение

```sh
git clone АДРЕС_РЕПОЗИТОРИЯ /opt/window-calculator
cd /opt/window-calculator
infra/setup.sh
cd infra && docker compose up -d --build --wait
```

`setup.sh` спросит домен, логин и строку `age1…`, придумает пароль и покажет его один раз.
На сервере остаётся только хеш в `infra/.env`.

Проверка: сайт спрашивает пароль; с паролем открывается; `docker compose ps` показывает три
контейнера. Перед настоящей работой внесите свои цены в разделе
«Прайс»: в новой установке они тестовые.

## 5. Копии вне сервера (R2)

1. Cloudflare → R2 → создать закрытый bucket. Бесплатно до 10 ГБ; Cloudflare может попросить
   карту.
2. API token с правом Object Read & Write **только на этот bucket**.
3. Заполнить четыре строки `R2_…` в `infra/.env` и выполнить:

```sh
cd /opt/window-calculator/infra
docker compose up -d
docker compose exec backup backup.sh
```

Должно появиться `Copy sent to R2`.

| Где         | Сколько хранится                         |
| ----------- | ---------------------------------------- |
| На сервере  | 14 последних дней, за которые есть копии |
| R2, daily   | 60 последних дней, за которые есть копии |
| R2, monthly | первая копия каждого месяца, всегда      |

## Восстановление

Проверьте его один раз сразу после запуска, а не в день аварии.

```sh
infra/restore.sh list
infra/restore.sh wc-2026-01-31T010000Z.db.gz.age < wc-backup-key.txt
```

Приложение на это время останавливается. Прежняя база сохраняется в `before-restore`, даже если
она повреждена. С неверным ключом ничего не меняется. После восстановления удалите ключ с сервера.

Сервер потерян: выполните шаги 2–4 на новом, скачайте копию из R2 и передайте путь к ней:

```sh
infra/restore.sh /root/2026-01.db.gz.age < wc-backup-key.txt
```

## Обслуживание

| Что                 | Команда                                                             |
| ------------------- | ------------------------------------------------------------------- |
| Обновить приложение | `infra/update.sh` (сначала делает копию базы)                       |
| Новый пароль        | `infra/setup.sh password`, затем `cd infra && docker compose up -d` |
| Состояние           | `cd infra && docker compose ps`                                     |
| Журнал              | `cd infra && docker compose logs --tail 100`                        |
| Копия сейчас        | `cd infra && docker compose exec backup backup.sh`                  |

Если удачной копии нет больше двух суток, в приложении появляется предупреждение, а у `backup`
статус `unhealthy`. Причина – в `docker compose logs backup`. Когда настроен R2, неудачная отправка
тоже считается неудачей.

Каждая сборка оставляет на диске кеш. Переполненный диск останавливает и базу, и копии, поэтому
время от времени на сервере (не на своём компьютере: команда очищает кеш всех проектов):

```sh
df -h /
docker image prune -f && docker builder prune -f
```

Сайт отвечает 429 – больше 300 запросов в минуту с одного адреса; через минуту пройдёт само.

## Проверить всё на своём компьютере

```sh
infra/setup.sh example.com ЛОГИН age1…
cd infra
export COMPOSE_FILE=docker-compose.yml:docker-compose.local.yml
RATE_PER_MINUTE=100000 docker compose up -d --build --wait
```

Сайт: https://localhost:8443 (браузер предупредит о сертификате). Тесты, из корня проекта:

```sh
E2E_BASE_URL=https://localhost:8443 E2E_USER=ЛОГИН E2E_PASSWORD=ПАРОЛЬ pnpm e2e
```

Тесты создают клиентов и меняют цены: на рабочем сервере их не запускать.
