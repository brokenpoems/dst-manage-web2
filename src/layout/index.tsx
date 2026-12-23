import {
    CloudServerOutlined,
    GithubFilled,
    LogoutOutlined, UserOutlined,
} from '@ant-design/icons';
import type {ProSettings} from '@ant-design/pro-components';
import {
    PageContainer,
    ProCard,
    ProConfigProvider,
    ProLayout,
} from '@ant-design/pro-components';
import {
    Typography,
    ConfigProvider,
    Dropdown, Avatar, Tag, Space, Skeleton
} from 'antd';
import {useEffect, useState} from 'react';
import PageBoundary from '../components/PageBoundary';
import defaultProps from './_defaultProps';
import {Outlet, useLocation} from "react-router";
import {useNavigate} from "react-router-dom";
import {useTranslation} from "react-i18next";

import {http} from '../utils/http';
import {ToggleLanguage} from "./Language.tsx";
import ToggleTheme from "./ToggleTheme.tsx";

import {useTheme} from "../hooks/useTheme";
import {useThemeConfigStore} from "../store/useThemeConfigStore";
import {useUserStore} from "../store/useUserStore";
import {getAntdLocale, syncDayjsLocale} from "../locales/antdLocale";

const {Link} = Typography;

export default () => {

    const [settings] = useState<Partial<ProSettings> | undefined>({
        fixSiderbar: true,
        fixedHeader: true,
        layout: 'mix',
        splitMenus: false,
        contentWidth: 'Fluid',
    });
    const firstPagePath = '/panel';
    const location = useLocation()
    const [pathname, setPathname] = useState(location.pathname);
    const paddingInlinePageContainerContent = 24;
    if (typeof document === 'undefined') {
        return <div/>;
    }

    const navigate = useNavigate()
    const {t, i18n} = useTranslation()

    useEffect(() => {
        syncDayjsLocale(i18n.resolvedLanguage)
    }, [i18n.resolvedLanguage])

    const user = useUserStore((state) => state.user)
    const loading = useUserStore((state) => state.loading)
    const fetchUser = useUserStore((state) => state.fetchUser)
    const clearUser = useUserStore((state) => state.clearUser)
    const [currentArchive, setCurrentArchive] = useState('');

    useEffect(() => {
        const match = document.cookie.match(/(?:^|;\s*)dst_selected_cluster=([^;]*)/);
        const cookieCluster = match ? decodeURIComponent(match[1]) : '';
        if (cookieCluster) setCurrentArchive(cookieCluster);
        fetch('/api/cluster/list', {credentials: 'same-origin', cache: 'no-store'})
            .then(resp => resp.json())
            .then(data => {
                if (data?.code === 200 && data.data?.current_cluster) {
                    setCurrentArchive(data.data.current_cluster);
                }
            })
            .catch(() => {});
    }, []);

    // Fetch user data when layout mounts
    useEffect(() => {
        fetchUser()
    }, [fetchUser])

    const logout = async () => {
        clearUser()
        // 清除记住的凭证
        // localStorage.removeItem('remembered-credentials')
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        const data = await http.get("/api/logout")
        console.log('logout', data);
        navigate('/login', {replace: true});

    };

    const {theme} = useTheme()
    const {themeConfig} = useThemeConfigStore();

    return (
        <div
            id="test-pro-layout"
            style={{
                overflow: 'auto',
            }}
        >
            <Skeleton loading={loading}>
            <ProConfigProvider dark={theme == 'dark'}>
                <ConfigProvider
                    locale={getAntdLocale(i18n.resolvedLanguage)}
                    getTargetContainer={() => {
                        return document.getElementById('test-pro-layout') || document.body;
                    }}
                    theme={{
                        token: {
                            fontSize: 14,
                            controlHeight: 32,
                            borderRadius: 8,
                            borderRadiusLG: 12,
                            ...themeConfig,
                        },
                        components: {
                            Card: {bodyPadding: 16},
                            Table: {cellPaddingBlock: 10, cellPaddingInline: 12},
                            Tabs: {horizontalItemPadding: '10px 0'},
                        },
                    }}
                >
                    <ProLayout
                        {...defaultProps}
                        appList={defaultProps.appList?.map(item => ({
                            ...item,
                            title: t(item.title as string),
                            desc: t(item.desc as string),
                        }))}
                        location={{
                            pathname,
                        }}
                        logo={(
                            <div onClick={()=>{
                                window.open('https://github.com/carrot-hu23/dst-admin-go', '_blank');
                            }} style={{cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px'}}>
                                <Tag bordered={false} color={themeConfig.colorPrimary}>v2.0+self</Tag>
                            </div>
                        )}
                        token={{
                            bgLayout: theme === 'dark' ? '#000000' : '#F1F2F5',
                            sider: {
                                colorMenuBackground: theme === 'dark'? '#000000' : '#FFFFFF',
                                colorBgMenuItemSelected: theme === 'dark'? '#383838' : '#F1F2F5',
                            },
                        }}
                        // siderMenuType="group"
                        menu={{
                            collapsedShowGroupTitle: true,
                        }}
                        menuDataRender={menuData => {
                            return menuData.map(menu => {
                                return {
                                    ...menu, name: t(menu.name as string),
                                    children: menu.children?.map(child => {
                                        return {
                                            ...child,
                                            name: t(child.name as string),
                                        }
                                    })
                                }
                            })
                        }}
                        title="dst-admin-go"
                        avatarProps={{
                            src: user?.photoURL || '/api/user/avatar?default=1',
                            size: 'small',
                            title: user?.displayName,
                            render: (_props, dom) => {
                                return (
                                    <Dropdown
                                        menu={{
                                            items: [
                                                {
                                                    key: 'logout',
                                                    icon: <LogoutOutlined/>,
                                                    label: t('header.logout'),
                                                    onClick: () => logout(),
                                                },
                                                {
                                                    key: 'userProfile',
                                                    icon: <UserOutlined />,
                                                    label: t('header.userProfile'),
                                                    onClick: () => navigate('/userProfile'),
                                                },
                                            ],
                                        }}
                                    >
                                        {dom}
                                    </Dropdown>
                                );
                            },
                        }}
                        actionsRender={() => {
                            if (typeof window === 'undefined') return [];
                            return [
                                <span
                                    key="currentArchive"
                                    title="当前面板操作的存档"
                                    style={{
                                        display: 'inline-flex', alignItems: 'center', maxWidth: 220,
                                        height: 28, padding: '0 10px', borderRadius: 14,
                                        border: '1px solid rgba(22,119,255,.35)', background: 'rgba(22,119,255,.08)',
                                        color: '#1677ff', fontSize: 12, whiteSpace: 'nowrap',
                                        overflow: 'hidden', textOverflow: 'ellipsis',
                                    }}
                                >当前存档：{currentArchive || '-'}</span>,
                                <div key="github" onClick={() => {
                                    window.open('https://github.com/carrot-hu23/dst-admin-go', '_blank');
                                }}><GithubFilled/></div>,
                                <ToggleLanguage key="language"/>,
                                <ToggleTheme key="theme"/>
                            ];
                        }}
                        headerTitleRender={(logo, title) => (
                            <Space wrap>
                                {logo}
                                {title}
                            </Space>
                        )}
                        onMenuHeaderClick={(e) => console.log(e)}
                        menuItemRender={(item, dom) => {
                            const childPaths = ['/levels/levels', '/levels/archiveLog', '/levels/worldCreate', '/setting', '/serviceLog', '/archiveManage', '/runningWorlds', '/modManager', '/worldTemplate']
                            const hasChildIcon = item.path && childPaths.includes(item.path) && item.icon
                            return (
                                <div
                                    onClick={() => {
                                        navigate(item.path as string)
                                        setPathname(item.path || firstPagePath);
                                    }}
                                >
                                    {hasChildIcon ? (
                                        <span style={{display: 'inline-flex', alignItems: 'center', gap: 8}}>
                                            <span className="ant-menu-item-icon" style={{fontSize: 14, minWidth: 14}}>{item.icon}</span>
                                            <span>{item.name}</span>
                                        </span>
                                    ) : dom}
                                </div>
                            )
                        }}
                        {...settings}
                    >
                        <PageContainer
                            token={{
                                paddingInlinePageContainerContent,
                            }}
                            // 去掉面包屑
                            breadcrumbRender={false}
                            title={false}
                        >
                            <PageBoundary key={location.pathname}>
                                {[firstPagePath, '/dashboard', '/home/clusterIni'].includes(location.pathname)
                                    ? <Outlet/>
                                    : <ProCard><Outlet/></ProCard>}
                            </PageBoundary>
                        </PageContainer>
                    </ProLayout>
                </ConfigProvider>
            </ProConfigProvider>
            </Skeleton>
        </div>
    );
};
