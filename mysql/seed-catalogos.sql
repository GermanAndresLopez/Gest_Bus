-- Datos iniciales (catálogos) para MySQL. Generado desde Supabase el 2026-12-09.
-- Incluye: periodos, facultades, programas, departamentos, ciudades, observaciones predefinidas, parámetros,
-- horario laboral, festivos y los 3 vehículos (PLACAS DE EJEMPLO: reemplácelas; ver BITACORA S5).
-- NO incluye usuarios (cree el primer administrador con: php artisan usuarios:crear-admin), asignaturas ni docentes.
-- Cargar:  mysql -u USUARIO -p BASE < mysql/seed-catalogos.sql   (después de mysql/schema.sql)
SET NAMES utf8mb4;

-- periodo_academico (3)
INSERT INTO `periodo_academico` (`id`, `nombre`, `fecha_inicio`, `fecha_fin`, `activo`) VALUES ('d0763d3c-004a-4cc9-b369-cb9692a8b9eb', '2025-2', '2025-08-04', '2025-12-12', 0);
INSERT INTO `periodo_academico` (`id`, `nombre`, `fecha_inicio`, `fecha_fin`, `activo`) VALUES ('eece157a-2793-4cb4-ac93-96d193182dc1', '2026-1', '2026-02-02', '2026-06-12', 0);
INSERT INTO `periodo_academico` (`id`, `nombre`, `fecha_inicio`, `fecha_fin`, `activo`) VALUES ('c98445e8-77ec-41e4-9511-b18ff096370b', '2026-2', '2026-08-03', '2026-12-18', 1);

-- facultad (7)
INSERT INTO `facultad` (`id`, `nombre`, `sigla`, `activo`) VALUES ('8a33263e-f523-480b-be8d-712f12895435', 'Facultad de Bellas Artes', NULL, 1);
INSERT INTO `facultad` (`id`, `nombre`, `sigla`, `activo`) VALUES ('b7bfb433-c794-471b-a89a-5572935218ac', 'Facultad de Ciencias Administrativas, Contables y Económicas', 'FACE', 1);
INSERT INTO `facultad` (`id`, `nombre`, `sigla`, `activo`) VALUES ('fd4885b2-8ff2-432a-9964-c6ace05af744', 'Facultad de Ciencias Básicas', NULL, 1);
INSERT INTO `facultad` (`id`, `nombre`, `sigla`, `activo`) VALUES ('40640dd8-ec83-4236-8669-fe160402b295', 'Facultad de Ciencias de la Educación', NULL, 1);
INSERT INTO `facultad` (`id`, `nombre`, `sigla`, `activo`) VALUES ('a4172aa0-bfc5-416e-9b52-ce893a74e478', 'Facultad de Ciencias de la Salud', NULL, 1);
INSERT INTO `facultad` (`id`, `nombre`, `sigla`, `activo`) VALUES ('cbe62b7b-8adb-4d2b-92e8-3388c84c31dc', 'Facultad de Derecho, Ciencias Políticas y Sociales', NULL, 1);
INSERT INTO `facultad` (`id`, `nombre`, `sigla`, `activo`) VALUES ('0692f1ff-08a0-442e-9596-c98a97bec7a1', 'Facultad de Ingenierías y Tecnologías', NULL, 1);

-- programa (23)
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('4e7c23c5-c072-4ca9-bac8-bf0a0c0cd65e', 'b7bfb433-c794-471b-a89a-5572935218ac', 'Administración de Empresas', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('bf81773c-96c3-41b0-8c62-d1cd232a3882', 'b7bfb433-c794-471b-a89a-5572935218ac', 'Administración de Empresas Turísticas y Hoteleras', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('5c4522a1-6a4f-49b2-a42a-9566275c9e63', 'b7bfb433-c794-471b-a89a-5572935218ac', 'Comercio Internacional', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('a8fb361f-0836-434c-93a3-5076a09696f0', 'b7bfb433-c794-471b-a89a-5572935218ac', 'Contaduría Pública', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('61abdc69-abd8-470e-8509-247bb4eadfae', 'cbe62b7b-8adb-4d2b-92e8-3388c84c31dc', 'Derecho', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('cc8cc3c7-2880-483f-ba30-2c42464023ab', 'b7bfb433-c794-471b-a89a-5572935218ac', 'Economía', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('ed866d1b-b54b-415a-aea0-c8ff75a3305a', 'a4172aa0-bfc5-416e-9b52-ce893a74e478', 'Enfermería', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('a4c9fa0e-1188-4929-9b3f-7506b13bfe58', 'a4172aa0-bfc5-416e-9b52-ce893a74e478', 'Fisioterapia', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('a5455ffc-6097-44b4-adbc-b8acc0141ba4', '0692f1ff-08a0-442e-9596-c98a97bec7a1', 'Ingeniería Agroindustrial', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('05413a67-a72c-489a-94c7-f4d80360dc12', '0692f1ff-08a0-442e-9596-c98a97bec7a1', 'Ingeniería Ambiental y Sanitaria', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('c843f41d-74fb-4679-a5af-be2e88ef1c43', '0692f1ff-08a0-442e-9596-c98a97bec7a1', 'Ingeniería de Sistemas', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('7c173ef4-b3f4-4043-a7fb-58ac5f6c54c5', '0692f1ff-08a0-442e-9596-c98a97bec7a1', 'Ingeniería Electrónica', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('204396e7-8174-4334-b9d4-878eb2bc9ada', 'a4172aa0-bfc5-416e-9b52-ce893a74e478', 'Instrumentación Quirúrgica', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('403152a9-56f7-48d9-a7ff-5b35832fa67a', '8a33263e-f523-480b-be8d-712f12895435', 'Licenciatura en Artes', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('f4d3dddb-936c-46b5-8f23-bce135b0321f', '40640dd8-ec83-4236-8669-fe160402b295', 'Licenciatura en Ciencias Naturales y Educación Ambiental', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('5c95e55a-f6ac-4090-a89d-3d99b0265203', '40640dd8-ec83-4236-8669-fe160402b295', 'Licenciatura en Educación Física, Recreación y Deportes', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('7544c81b-0243-4766-8ec9-12dcd510fafd', '40640dd8-ec83-4236-8669-fe160402b295', 'Licenciatura en Español e Inglés', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('5af36ebd-a0a0-4ace-8eac-ab8a3bd95a38', '40640dd8-ec83-4236-8669-fe160402b295', 'Licenciatura en Literatura y Lengua Castellana', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('83128930-8c2c-471d-a21c-fbdff67d1395', '40640dd8-ec83-4236-8669-fe160402b295', 'Licenciatura en Matemáticas', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('fac77e77-c046-4f3e-b9aa-de232722a6e7', 'fd4885b2-8ff2-432a-9964-c6ace05af744', 'Microbiología', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('b79d6a37-f901-43ff-aeca-c270b1a2666d', '8a33263e-f523-480b-be8d-712f12895435', 'Música', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('20bdfab0-a285-459f-b226-680b246ffcd6', 'cbe62b7b-8adb-4d2b-92e8-3388c84c31dc', 'Psicología', 'pregrado', 1);
INSERT INTO `programa` (`id`, `facultad_id`, `nombre`, `nivel`, `activo`) VALUES ('d3553766-6aff-4667-ad35-a4459ad3ee45', 'cbe62b7b-8adb-4d2b-92e8-3388c84c31dc', 'Sociología', 'pregrado', 1);

-- departamento (33)
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('317581aa-8c9b-4559-b95b-152ebfe3e6b6', 'Amazonas', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('623646e9-4dc5-4a86-a8c8-4259df72ce09', 'Antioquia', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('3cc9585b-1f5b-4267-84d7-4cc613cd9675', 'Arauca', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('a3cad64a-119a-407e-a501-420fe6956e6c', 'Atlántico', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('80900d32-8537-4ea1-8ec9-3bde42fc7029', 'Bogotá D.C.', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('da3df5d2-b7f1-4e92-934d-a189f58ffc10', 'Bolívar', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('3f067905-563d-45eb-bb0c-23b93e5a6cc4', 'Boyacá', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('73e195e7-d430-4a65-a2fa-0d0ab40faef3', 'Caldas', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('5fdfb3af-a439-43c3-935a-803ae1b577e9', 'Caquetá', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('3490bca9-9e81-40fa-b782-cf0dbc151457', 'Casanare', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('72179851-edd0-48d6-ab82-685e3fa1156d', 'Cauca', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('5a03778e-02c7-4223-b372-7daea7821d1a', 'Cesar', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('be0fe00f-b004-4dea-ac9a-808c693fb7f6', 'Chocó', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('07c012eb-c002-4c62-9db1-4210db34f84d', 'Córdoba', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('5078025e-285a-42b1-94b9-e8981716765a', 'Cundinamarca', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('45e3d26f-b789-404c-be17-cff704a96d36', 'Guainía', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('9d7c6f6c-a429-446c-8144-478576c52d5f', 'Guaviare', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('4a53cf33-9e70-425b-9419-063953d41bfb', 'Huila', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('edd51573-d70b-4ebd-8b32-034f81c0e6a1', 'La Guajira', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('7a116f5a-eed2-4687-b5d3-1dfccf8acdef', 'Magdalena', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('e70a4df6-ad59-4607-a584-64194e7557f7', 'Meta', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('7d6464e4-d983-427e-b055-1e45dcee5331', 'Nariño', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('95134797-886c-43f9-804f-aa4d9eaa3379', 'Norte de Santander', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('fbeba56b-ddd9-4cc0-9b17-8d4f56df9fef', 'Putumayo', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('b64d8b20-9809-46cb-ad87-b49ccac65629', 'Quindío', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('55b93bad-db69-48de-ab12-1a48dfd87cbe', 'Risaralda', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('6befb6e8-b540-4bb5-aa5d-431374e41229', 'San Andrés y Providencia', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('77068559-5a0b-470c-a8c2-3db7c797b5f6', 'Santander', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('474ad5fe-c21b-45e2-870f-f9cdf57afd7f', 'Sucre', 1);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('a04f2484-a913-4586-9448-08f653543d39', 'Tolima', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('13fcc91d-fa4e-4291-b13c-6b7e00131a70', 'Valle del Cauca', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('57febe14-894a-4974-bc3e-0e221dc8c168', 'Vaupés', 0);
INSERT INTO `departamento` (`id`, `nombre`, `region_caribe`) VALUES ('ec8d35bf-4c06-4877-bf51-d5a293c2750f', 'Vichada', 0);

-- ciudad (45)
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('5a06e155-5eed-4070-b07d-9abb5201344d', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Aguachica');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('83c828c5-2a9b-45a3-b8c4-f1dfb329d7f2', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Agustín Codazzi');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('eb906b9d-c1a0-4283-9c5e-4773511e7664', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Atánquez');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('51187056-226f-4704-8fd1-2d3c593433a5', 'a3cad64a-119a-407e-a501-420fe6956e6c', 'Barranquilla');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('26418afe-e5a3-4d8b-94ec-778c7fc554da', '80900d32-8537-4ea1-8ec9-3bde42fc7029', 'Bogotá');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('393ff4f0-b17a-4dfe-89cc-bd6995f2f578', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Bosconia');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('91d595f2-e532-4da8-8a7e-7655c2a43368', '77068559-5a0b-470c-a8c2-3db7c797b5f6', 'Bucaramanga');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('bcd0e5b1-2299-4a6a-87f5-a69f7e2ecd2c', '13fcc91d-fa4e-4291-b13c-6b7e00131a70', 'Buga');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('ed0d5d5e-6cf8-4aaf-9a64-ac93eb794763', '5078025e-285a-42b1-94b9-e8981716765a', 'Cajicá');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('3772c1fa-563f-4268-9650-02e581853fa9', '13fcc91d-fa4e-4291-b13c-6b7e00131a70', 'Cali');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('7f901c8a-5e98-49e2-8490-ece79b25ee76', 'da3df5d2-b7f1-4e92-934d-a189f58ffc10', 'Cartagena');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('c6c1b24d-e0eb-4892-8d84-5461444a601c', '7a116f5a-eed2-4687-b5d3-1dfccf8acdef', 'Ciénaga');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('8e42ad7f-e0de-4d1d-bd3c-3efe0f8b7769', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Curumaní');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('deeae1bf-8f4c-4953-91a5-6e27ab8d271a', '55b93bad-db69-48de-ab12-1a48dfd87cbe', 'Dosquebradas');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('c30369ed-4545-471b-9aab-fe88dd7605d5', '5a03778e-02c7-4223-b372-7daea7821d1a', 'El Copey');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('a5ddd5ed-e340-49eb-898e-d045d5dead2d', '5078025e-285a-42b1-94b9-e8981716765a', 'Gachancipá');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('5c5a5d3d-8b41-467b-b964-880b9c7c7483', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Guatapurí');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('270b28da-b7d3-48f8-b363-a0b9411e8f0a', 'a04f2484-a913-4586-9448-08f653543d39', 'Ibagué');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('d86202ee-36d7-4420-a9eb-5658285b2d87', '5a03778e-02c7-4223-b372-7daea7821d1a', 'La Gloria');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('e0e9d25b-8c09-4220-8411-8d9fe01b5900', '5a03778e-02c7-4223-b372-7daea7821d1a', 'La Jagua de Ibirico');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('3e064154-99c7-4110-b13d-3c6e1276a0ea', '5078025e-285a-42b1-94b9-e8981716765a', 'La Mesa');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('dfa7e6c7-4fb0-4f71-a9e4-a8641aad63c8', '5a03778e-02c7-4223-b372-7daea7821d1a', 'La Mina');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('faf8182b-98bd-487b-a700-ec061ec8ecae', '5a03778e-02c7-4223-b372-7daea7821d1a', 'La Paz');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('79210f91-420e-473f-b61f-ed4d323a4767', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Manaure');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('39d1f9ed-ea53-441e-b418-734f5d369c6f', '73e195e7-d430-4a65-a2fa-0d0ab40faef3', 'Manizales');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('f1afb95f-ab6a-4ad6-bcd3-3f71066f16b0', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Mariangola');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('35735f9c-9103-44a7-a184-b2797f55aec2', '623646e9-4dc5-4a86-a8c8-4259df72ce09', 'Medellín');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('bbf92418-8f0a-476f-a855-aecaddec2bba', '95134797-886c-43f9-804f-aa4d9eaa3379', 'Ocaña');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('54b15591-d1e2-462f-b9dc-1f3040471faa', '13fcc91d-fa4e-4291-b13c-6b7e00131a70', 'Palmira');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('7657d491-aab4-4e28-bc86-4156cb4c9a1d', 'edd51573-d70b-4ebd-8b32-034f81c0e6a1', 'Palomino');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('55a7ba1a-1b86-44f8-88ee-f11a14aa8409', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Pueblo Bello');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('64a76705-3304-42f0-ac7c-0b1643a2a73b', 'edd51573-d70b-4ebd-8b32-034f81c0e6a1', 'Riohacha');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('9cfcb442-2b89-4778-b009-9a022e7dbb24', 'da3df5d2-b7f1-4e92-934d-a189f58ffc10', 'San Basilio de Palenque');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('d19b8bbf-ce6d-4ca2-859f-3aa788e5eb07', '5a03778e-02c7-4223-b372-7daea7821d1a', 'San Diego');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('8b12d23a-2582-47cd-afa6-336f404fb8bb', '77068559-5a0b-470c-a8c2-3db7c797b5f6', 'San Gil');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('41112708-6dc4-4c2f-8e20-73e1fd81967c', 'da3df5d2-b7f1-4e92-934d-a189f58ffc10', 'San Jacinto');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('470229ec-0a57-4d5e-a1c3-7dfbfccb3116', 'edd51573-d70b-4ebd-8b32-034f81c0e6a1', 'San Juan del Cesar');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('f8cb5d61-5d17-40f5-8379-1d8f2fc4a5aa', '7a116f5a-eed2-4687-b5d3-1dfccf8acdef', 'Santa Marta');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('e13862d1-0313-445c-b31d-eaca328bef55', '5078025e-285a-42b1-94b9-e8981716765a', 'Simijaca');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('dfc3754f-62a7-4184-8967-17e9a23ddfb6', '474ad5fe-c21b-45e2-870f-f9cdf57afd7f', 'Sincelejo');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('88683c68-a52c-4e20-99c5-a3d2b9c76fe2', '13fcc91d-fa4e-4291-b13c-6b7e00131a70', 'Tuluá');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('0463345b-d06f-4ffd-b385-804412dc7981', 'edd51573-d70b-4ebd-8b32-034f81c0e6a1', 'Urumita');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('febccc0b-35bb-4ee9-b0c2-f07fc7680141', '5a03778e-02c7-4223-b372-7daea7821d1a', 'Valledupar');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('e391e705-e751-453f-b5b1-ec0ad0f4f2bc', 'edd51573-d70b-4ebd-8b32-034f81c0e6a1', 'Villanueva');
INSERT INTO `ciudad` (`id`, `departamento_id`, `nombre`) VALUES ('9412557e-3919-4467-a934-002c91c70659', '13fcc91d-fa4e-4291-b13c-6b7e00131a70', 'Zarzal');

-- observacion_predefinida (12)
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('92393792-19b2-47d2-9238-eeee40b51ad0', 't_seguimiento', 'tutoria', 'Verificar y realizar seguimiento al desarrollo de las prácticas de los estudiantes en los diferentes municipios.', 0, NULL, 1, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('52a2fb19-ed00-431f-9768-07f91b8e45b7', 'poliza', 'salida', 'Activar póliza de estudiantes y docente(s).', 0, NULL, 1, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('fb15ca45-578f-42ba-99f6-6ba3e707542f', 't_tiquetes_aereos_viaticos', 'tutoria', 'Se requieren tiquetes aéreos y viáticos para el docente.', 0, NULL, 2, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('75ec3362-f4d8-453f-bd20-69d9b0564cce', 'bus_institucional', 'salida', 'Se requiere bus institucional.', 0, NULL, 2, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('6d0551f8-8408-4826-974b-3823f695534f', 'sin_bus', 'salida', 'No se requiere bus institucional; cada persona debe llegar al sitio.', 0, NULL, 3, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('c158071c-2e69-42fb-914f-05937b632f7b', 't_tiquetes_intermunicipal_viaticos', 'tutoria', 'Se requieren tiquetes aéreos, transporte intermunicipal y viáticos para el docente.', 0, NULL, 3, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('d4ce4afa-7990-4d7b-bc24-9a80643661e0', 't_terrestre_viaticos', 'tutoria', 'Se requiere transporte terrestre y viáticos para el docente.', 0, NULL, 4, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('0c3d6fdf-2dc6-4a79-a86c-b85b82283c65', 'costo_estudiante', 'salida', 'El costo de la actividad (entrada, hotel, circuito o inscripción) lo asume cada estudiante.', 0, NULL, 4, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('59e42b20-1401-46a4-986d-ac3958278925', 'viaticos_docentes', 'salida', 'Se requieren viáticos para {valor} docente(s).', 1, 'entero', 5, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('74747b9b-01d6-436b-989e-b596534f6e88', 'apoyo_transporte_viaticos', 'salida', 'Se requiere apoyo de transporte y viáticos al docente por parte de la universidad.', 0, NULL, 6, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('037e1da9-7335-48f5-9c80-deeeab555e10', 'horario_clase', 'salida', 'La actividad se desarrolla en el día y horario de clase.', 0, NULL, 7, 1);
INSERT INTO `observacion_predefinida` (`id`, `clave`, `aplica_a`, `texto`, `requiere_valor`, `tipo_valor`, `orden`, `activo`) VALUES ('cd7c1616-f205-416e-b4f3-a7b30cdb143d', 'inscripcion', 'salida', 'Pago de inscripción por estudiante: ${valor}.', 1, 'moneda', 8, 1);

-- parametro (5)
INSERT INTO `parametro` (`clave`, `valor`, `descripcion`) VALUES ('correo_notificaciones_sg', 'serviciosgenerales@upc.test', 'Correo de Servicios Generales para notificaciones');
INSERT INTO `parametro` (`clave`, `valor`, `descripcion`) VALUES ('correo_notificaciones_vicerrectoria', 'vicerrectoria@upc.test', 'Correo de Vicerrectoría para notificaciones');
INSERT INTO `parametro` (`clave`, `valor`, `descripcion`) VALUES ('horas_revision', '4', 'Horas laborales de revisión del vehículo después del regreso');
INSERT INTO `parametro` (`clave`, `valor`, `descripcion`) VALUES ('permitir_registro_sin_cupo', 'true', 'Permite registrar una salida sin cupo ni contrato, sin transporte, para revisión (supuesto S3)');
INSERT INTO `parametro` (`clave`, `valor`, `descripcion`) VALUES ('reservas_sg_requieren_aprobacion', 'false', 'Si es true, las reservas de Servicios Generales requieren aprobación de Vicerrectoría (supuesto S2)');

-- horario_laboral (10)
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('48c15848-7015-40eb-aa6a-057a0db72bf1', 1, '07:00:00', '12:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('28dfb4a4-b1a0-4d96-bb5e-fdb8238eae49', 1, '14:00:00', '18:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('a04c7d66-ca2d-42df-8fd4-b1051f5c0d87', 2, '07:00:00', '12:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('e8daac95-e785-4ad4-a3b7-3b556526c35b', 2, '14:00:00', '18:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('2cba1719-73af-441c-abc5-22c175780c2f', 3, '07:00:00', '12:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('8ef2094d-fd7a-4c41-ae1a-d94aa3bf5254', 3, '14:00:00', '18:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('a70eaa9c-acca-4e49-a10b-139180ce1b58', 4, '07:00:00', '12:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('386823df-24e3-4bfe-95cd-09d29e862188', 4, '14:00:00', '18:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('fe5c277f-09e1-4c64-bd44-db10e536ed40', 5, '07:00:00', '12:00:00');
INSERT INTO `horario_laboral` (`id`, `dia_semana`, `hora_inicio`, `hora_fin`) VALUES ('2ebef1b7-0c0e-45d5-90fa-988e393ca683', 5, '14:00:00', '18:00:00');

-- festivo (33)
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-01-01', 'Año Nuevo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-01-12', 'Día de los Reyes Magos');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-03-23', 'Día de San José');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-04-02', 'Jueves Santo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-04-03', 'Viernes Santo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-05-01', 'Día del Trabajo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-05-18', 'Ascensión del Señor');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-06-08', 'Corpus Christi');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-06-15', 'Sagrado Corazón de Jesús');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-06-29', 'San Pedro y San Pablo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-07-20', 'Día de la Independencia');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-08-07', 'Batalla de Boyacá');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-08-17', 'Asunción de la Virgen');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-10-12', 'Día de la Raza');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-11-02', 'Todos los Santos');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-11-16', 'Independencia de Cartagena');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-12-08', 'Inmaculada Concepción');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2026-12-25', 'Navidad');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-01-01', 'Año Nuevo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-01-11', 'Día de los Reyes Magos');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-03-22', 'Día de San José');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-03-25', 'Jueves Santo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-03-26', 'Viernes Santo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-05-10', 'Ascensión del Señor');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-05-31', 'Corpus Christi');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-06-07', 'Sagrado Corazón de Jesús');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-07-05', 'San Pedro y San Pablo');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-07-20', 'Día de la Independencia');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-08-16', 'Asunción de la Virgen');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-10-18', 'Día de la Raza');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-11-01', 'Todos los Santos');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-11-15', 'Independencia de Cartagena');
INSERT INTO `festivo` (`fecha`, `descripcion`) VALUES ('2027-12-08', 'Inmaculada Concepción');

-- vehiculo (3)
INSERT INTO `vehiculo` (`id`, `nombre`, `placa`, `tipo`, `capacidad_total`, `capacidad_util`, `activo`) VALUES ('fdd05c5b-b79e-433d-9872-67b0404cf233', 'Bus 1', 'UPC-001', 'bus', 42, 40, 1);
INSERT INTO `vehiculo` (`id`, `nombre`, `placa`, `tipo`, `capacidad_total`, `capacidad_util`, `activo`) VALUES ('95cb67a0-c000-4e22-8b71-2a29f04ea66c', 'Bus 2', 'UPC-002', 'bus', 42, 40, 1);
INSERT INTO `vehiculo` (`id`, `nombre`, `placa`, `tipo`, `capacidad_total`, `capacidad_util`, `activo`) VALUES ('4207f075-4ec0-4e8e-b042-e2c63b794199', 'Buseta', 'UPC-003', 'buseta', 29, 27, 1);

