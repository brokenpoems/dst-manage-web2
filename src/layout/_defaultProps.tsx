import {
    AppstoreOutlined,
    CompassOutlined,
    FileTextOutlined,
    FolderAddOutlined,
    SlidersOutlined,
    DashboardOutlined,
    DesktopOutlined,
    FolderOutlined,
    FolderOpenOutlined,
    GithubOutlined,
    GlobalOutlined,
    HomeOutlined,
    ThunderboltOutlined,
    SettingOutlined,
    SmileFilled, TeamOutlined,
} from '@ant-design/icons';
export default {
    route: {
        routes: [
            {
                path: '/dashboard',
                name: '总览',
                icon: <DashboardOutlined />,
            },
            {
                path: '/levels',
                name: 'menu.levels',
                icon: <AppstoreOutlined />,
                routes: [
                    {
                        path: '/levels/levels',
                        name: 'menu.levels.levels',
                        icon: <SlidersOutlined />,
                    },
                    {
                        path: '/levels/archiveLog',
                        name: '存档日志',
                        icon: <FileTextOutlined />,
                    },
                    {
                        path: '/levels/worldCreate',
                        name: '新建存档',
                        icon: <FolderAddOutlined />,
                    },
                ],
            },
            {
                path: '/system',
                name: '系统功能',
                icon: <SettingOutlined />,
                routes: [
                    {
                        path: '/setting',
                        name: 'menu.setting',
                        icon: <SettingOutlined />,
                    },
                    {
                        path: '/serviceLog',
                        name: '系统日志',
                        icon: <FileTextOutlined />,
                    },
                    {
                        path: '/archiveManage',
                        name: '存档管理',
                        icon: <FolderOpenOutlined />,
                    },
                    {
                        path: '/runningWorlds',
                        name: '运行中的世界',
                        icon: <ThunderboltOutlined />,
                    },
                    {
                        path: '/modManager',
                        name: '模组管理',
                        icon: <AppstoreOutlined />,
                    },
                    {
                        path: '/worldTemplate',
                        name: '存档模板',
                        icon: <FolderOutlined />,
                    },
                ],
            },
            {
                path: '/lobby',
                name: 'menu.lobby',
                icon: <CompassOutlined />,
            },
            {
                path: '/help',
                name: 'menu.help',
                icon: <SmileFilled />,
            },
            {
                path: '/github',
                name: 'menu.github',
                icon: <GithubOutlined />,
            },
        ],
    },
    location: {
        pathname: '/levels/levels',
    },
    appList: [
        {
            // icon: 'https://gw.alipayobjects.com/zos/rmsportal/KDpgvguMpGfqaHPjicRK.svg',
            title: 'menu.appList.dstserverlist.title',
            desc: 'menu.appList.dstserverlist.desc',
            url: 'https://dstserverlist.top/',
            target: '_blank',
        },
        {
            // icon: 'https://gw.alipayobjects.com/zos/rmsportal/KDpgvguMpGfqaHPjicRK.svg',
            title: 'menu.appList.ipRelay.title',
            desc: 'https://server.dstapi.com/server/',
            url: 'https://server.dstapi.com/server/',
            target: '_blank',
        },

    ],
};
